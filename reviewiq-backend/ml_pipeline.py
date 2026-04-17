import os
import time
import requests
from dotenv import load_dotenv

load_dotenv()

HF_API_KEY = os.environ.get("HF_API_KEY", "")
HF_BASE = "https://api-inference.huggingface.co/models"

def _get_headers() -> dict:
    return {"Authorization": f"Bearer {HF_API_KEY}"}

def run_sentiment(text: str) -> dict:
    """
    Run sentiment analysis using Twitter RoBERTa model.
    Maps output to 'positive', 'neutral', 'negative'.
    """
    url = f"{HF_BASE}/cardiffnlp/twitter-roberta-base-sentiment-latest"
    payload = {"inputs": text}
    
    def _make_request():
        response = requests.post(url, headers=_get_headers(), json=payload)
        response.raise_for_status()
        return response.json()

    try:
        data = _make_request()
    except Exception:
        # If API error or model loading (such as 503 Service Unavailable), retry once after 3 seconds
        time.sleep(3)
        data = _make_request()
        
    # The API typically returns a list of lists: [[{"label": "LABEL_2", "score": 0.9}, ...]]
    if isinstance(data, list) and len(data) > 0 and isinstance(data[0], list):
        predictions = data[0]
    elif isinstance(data, list) and len(data) > 0:
        predictions = data
    else:
        raise ValueError(f"Unexpected response formatting from HuggingFace API: {data}")
        
    # Find the top predicted label
    top_pred = max(predictions, key=lambda x: x["score"])
    
    # Map LABEL_* to human-readable sentiments
    label_map = {
        "LABEL_0": "negative",
        "LABEL_1": "neutral",
        "LABEL_2": "positive"
    }
    
    label = label_map.get(top_pred.get("label"), "neutral")
    return {"label": label, "score": top_pred.get("score", 0.0)}


def run_zero_shot(text: str) -> dict:
    """
    Run zero-shot classification to detect common issues.
    """
    url = f"{HF_BASE}/facebook/bart-large-mnli"
    payload = {
        "inputs": text,
        "parameters": {
            "candidate_labels": [
                "packaging damage", "delivery delay", 
                "product quality", "customer support", "pricing issue", 
                "taste or smell", "battery life", "durability"
            ],
            "multi_label": True
        }
    }
    
    response = requests.post(url, headers=_get_headers(), json=payload)
    response.raise_for_status()
    data = response.json()
    
    issues = []
    if "labels" in data and "scores" in data:
        for label, score in zip(data["labels"], data["scores"]):
            if score > 0.25:
                issues.append({"label": label, "score": score})
                
    # Ensure they are sorted descending by score
    issues.sort(key=lambda x: x["score"], reverse=True)
                
    return {"issues": issues}


def run_ner(text: str) -> list:
    """
    Run Named Entity Recognition to extract locations.
    """
    url = f"{HF_BASE}/dslim/bert-base-NER"
    payload = {"inputs": text}
    
    response = requests.post(url, headers=_get_headers(), json=payload)
    response.raise_for_status()
    data = response.json()
    
    locations = set()
    for ent in data:
        # Group is sometimes keyed as 'entity_group' or 'entity'
        group = ent.get("entity_group", "") or ent.get("entity", "")
        if "LOC" in group:
            word = ent.get("word", "")
            if word:
                locations.add(word)
                
    return list(locations)


def detect_sarcasm(text: str, sentiment_label: str, rating: int) -> bool:
    """
    Rule-based sarcasm detection based on sentiment, rating, and keywords.
    """
    if rating >= 4 and sentiment_label == "negative":
        return True
    if rating <= 2 and sentiment_label == "positive":
        return True
        
    if "NOT" in text or "lol" in text.lower() or "wow thanks" in text.lower() or "great job NOT" in text:
        return True
        
    return False


def process_single_review(review: dict) -> dict:
    """
    Process a single review completely through the ML pipeline.
    """
    review_id = review.get("review_id")
    text = review.get("review_text", "")
    rating = int(review.get("rating", 0))
    
    # Initialize defaults in case of failure
    sentiment_label = "neutral"
    sentiment_score = 0.0
    issues = []
    locations = []
    
    try:
        sent_res = run_sentiment(text)
        sentiment_label = sent_res.get("label", "neutral")
        sentiment_score = sent_res.get("score", 0.0)
    except Exception:
        pass
        
    try:
        zs_res = run_zero_shot(text)
        issues = zs_res.get("issues", [])
    except Exception:
        pass
        
    try:
        locations = run_ner(text)
    except Exception:
        pass
        
    is_sarcastic = detect_sarcasm(text, sentiment_label, rating)
    
    # If no firm business rule is provided, we can default to False or infer based on score
    is_ambiguous = (sentiment_label == "neutral" and sentiment_score > 0.0 and sentiment_score < 0.6)
    if not sentiment_score:
       is_ambiguous = False

    primary_issue = issues[0]["label"] if len(issues) > 0 else None
    primary_location = locations[0] if len(locations) > 0 else None
    
    return {
        "review_id": review_id,
        "sentiment_label": sentiment_label,
        "sentiment_score": sentiment_score,
        "issues": issues,
        "locations": locations,
        "is_sarcastic": is_sarcastic,
        "is_ambiguous": is_ambiguous,
        "primary_issue": primary_issue,
        "primary_location": primary_location
    }
