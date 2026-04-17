import os
import io
import time
import json
import anthropic
from typing import Optional, List, Dict
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
from rapidfuzz import fuzz
from langdetect import detect
from langdetect.lang_detect_exception import LangDetectException
from collections import defaultdict, Counter

from data_store import (
    save_review, get_all_reviews, 
    save_analyzed, get_all_analyzed, clear_all
)
from ml_pipeline import process_single_review
from root_cause import (
    build_issue_region_matrix, 
    detect_patterns, 
    format_for_claude
)

# Load environment variables from .env file
load_dotenv()

app = FastAPI(title="ReviewIQ Backend")

# Enable CORS for all origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/api/ingest")
async def ingest_reviews(request: Request):
    content_type = request.headers.get("content-type", "")
    
    reviews = []
    
    if "multipart/form-data" in content_type:
        form = await request.form()
        file = form.get("file")
        if not file or not hasattr(file, "read"):
            raise HTTPException(status_code=400, detail="Missing or invalid file")
            
        content = await file.read()
        try:
            df = pd.read_csv(io.BytesIO(content))
            df = df.where(pd.notnull(df), None)
            reviews = df.to_dict("records")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Error parsing CSV: {str(e)}")
            
    elif "application/json" in content_type:
        body = await request.json()
        if "reviews" not in body:
            raise HTTPException(status_code=400, detail="Missing 'reviews' list in JSON body")
        reviews = body["reviews"]
    else:
        raise HTTPException(status_code=400, detail="Unsupported Content-Type")

    total_received = len(reviews)
    
    duplicates_flagged = 0
    bots_flagged = 0
    languages_found = set()
    
    existing_reviews = get_all_reviews()
    all_known_texts = [r.get("review_text", "") for r in existing_reviews if r.get("review_text")]
    
    reviewer_baskets = defaultdict(list)
    for r in existing_reviews:
        reviewer_id = r.get("reviewer_id")
        if reviewer_id:
            reviewer_baskets[reviewer_id].append(r)
            
    processed_reviews = []
    
    for review in reviews:
        review["is_duplicate"] = False
        review["is_bot"] = False
        
        text = str(review.get("review_text", ""))
        
        is_duplicate = False
        if text and text.lower() != 'none':
            for known_text in all_known_texts:
                if fuzz.ratio(text, known_text) > 85:
                    is_duplicate = True
                    duplicates_flagged += 1
                    break
        
        review["is_duplicate"] = is_duplicate
        
        if not is_duplicate and text and text.lower() != 'none':
            all_known_texts.append(text)
            
        language = "unknown"
        if text.strip() and text.lower() != 'none':
            try:
                language = detect(text)
            except LangDetectException:
                pass
        review["language"] = language
        languages_found.add(language)
        
        reviewer_id = review.get("reviewer_id")
        if reviewer_id:
            reviewer_baskets[reviewer_id].append(review)
            
        processed_reviews.append(review)
        
    for reviewer_id, user_reviews in reviewer_baskets.items():
        if len(user_reviews) >= 3:
            is_bot = False
            texts = [r.get("review_text", "") for r in user_reviews]
            
            for i in range(len(texts)):
                for j in range(i + 1, len(texts)):
                    if fuzz.ratio(str(texts[i]), str(texts[j])) > 80:
                        is_bot = True
                        break
                if is_bot:
                    break
                    
            if is_bot:
                for r in user_reviews:
                    if not r.get("is_bot", False):
                        r["is_bot"] = True
                        if r in processed_reviews:
                            bots_flagged += 1

    for r in existing_reviews:
        if r.get("is_bot", False):
            save_review(r)
            
    for r in processed_reviews:
        save_review(r)
        
    return {
        "total_received": total_received,
        "duplicates_flagged": duplicates_flagged,
        "bots_flagged": bots_flagged,
        "ingested": len(processed_reviews),
        "languages_found": list(languages_found)
    }


@app.post("/api/analyze")
async def analyze_reviews():
    all_reviews = get_all_reviews()
    
    valid_reviews = [
        r for r in all_reviews 
        if r.get("is_duplicate") is False and r.get("is_bot") is False
    ]
    
    results = []
    batch_size = 10
    
    for i in range(0, len(valid_reviews), batch_size):
        batch = valid_reviews[i : i + batch_size]
        
        for review in batch:
            result = process_single_review(review)
            save_analyzed(result)
            results.append(result)
            
        if i + batch_size < len(valid_reviews):
            time.sleep(1.5)
            
    return {
        "analyzed": len(results),
        "results": results
    }


@app.get("/api/reviews")
def get_reviews():
    return get_all_reviews()


@app.get("/api/analyzed")
def get_analyzed():
    return get_all_analyzed()


@app.delete("/api/clear")
def clear_data():
    clear_all()
    return {"message": "Both stores explicitly cleared."}


@app.get("/api/trends")
def get_trends():
    analyzed = get_all_analyzed()
    reviews = get_all_reviews()
    
    review_map = {r.get("review_id"): r for r in reviews}
    
    joined = []
    for a in analyzed:
        rid = a.get("review_id")
        if rid in review_map:
            rev_data = review_map[rid]
            joined.append({
                "review_id": rid,
                "date": rev_data.get("date", ""),
                "review_text": rev_data.get("review_text", ""),
                "primary_issue": a.get("primary_issue"),
                "issues": a.get("issues", [])
            })
            
    joined.sort(key=lambda x: str(x.get("date")) if x.get("date") is not None else "")
    
    if not joined:
        return []
        
    window_size = 50
    step = 25
    windows = []
    
    i = 0
    while i < len(joined):
        w = joined[i : i + window_size]
        windows.append(w)
        if i + window_size >= len(joined):
            break
        i += step
        
    all_issues = set()
    for w in windows:
        for r in w:
            iss = r.get("primary_issue")
            if iss:
                all_issues.add(iss)
                
    results = []
    for issue in all_issues:
        issue_windows = []
        
        for idx, w in enumerate(windows):
            count = sum(1 for r in w if r.get("primary_issue") == issue)
            pct = (count / len(w) * 100) if len(w) > 0 else 0.0
            issue_windows.append({
                "index": idx + 1,
                "pct": round(pct, 1),
                "count": count
            })
            
        earliest_pct = issue_windows[0]["pct"]
        latest_pct = issue_windows[-1]["pct"]
        delta_pct = latest_pct - earliest_pct
        
        if latest_pct >= 2 * earliest_pct and latest_pct > 10.0:
            trend_type = "EMERGING_ISSUE"
        elif earliest_pct > 30.0 and latest_pct < earliest_pct * 0.5:
            trend_type = "ANOMALY"
        else:
            trend_type = "STABLE"
            
        latest_w = windows[-1]
        samples = [r.get("review_text") for r in latest_w if r.get("primary_issue") == issue][:2]
        
        results.append({
            "issue": issue,
            "trend_type": trend_type,
            "delta_pct": round(delta_pct, 1),
            "windows": issue_windows,
            "sample_reviews": [str(s) for s in samples if s]
        })
        
    results.sort(key=lambda x: x["delta_pct"], reverse=True)
    
    return results


@app.get("/api/rootcause")
def get_root_cause():
    analyzed = get_all_analyzed()
    if not analyzed:
        return []

    trends_data = get_trends()
    formatted_trends = [{"issue": t["issue"], "trend": t["trend_type"]} for t in trends_data]
    
    matrix = build_issue_region_matrix(analyzed)
    patterns = detect_patterns(matrix)
    
    formatted_patterns = format_for_claude(patterns, formatted_trends)
    
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key or api_key == "your_key_here":
        raise HTTPException(status_code=500, detail="ANTHROPIC_API_KEY environment variable is missing or placeholder.")
        
    client = anthropic.Anthropic(api_key=api_key)
    
    try:
        response = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=1500,
            system="You are a customer intelligence analyst. Given issue patterns from customer reviews, generate root causes and business action tickets. Respond ONLY in valid JSON. No markdown.",
            messages=[{
                "role": "user",
                "content": f"""Based on these patterns from customer review analysis:

{formatted_patterns}

Generate exactly 4 actionable tickets in this JSON format:
[{{
  "root_cause": "one sentence explanation",
  "affected_region": "region name or 'nationwide'",
  "issue_type": "issue label",
  "priority": "P1" or "P2" or "P3",
  "ticket_title": "short action title",
  "ticket_description": "2-3 sentence description of what team should do",
  "supporting_evidence": "stat from the data"
}}]"""
            }]
        )
        
        content = response.content[0].text.strip()
        if content.startswith("```json"):
            content = content[7:]
        elif content.startswith("```"):
            content = content[3:]
            
        if content.endswith("```"):
            content = content[:-3]
            
        content = content.strip()
        tickets = json.loads(content)
        return tickets
        
    except json.JSONDecodeError:
        raise HTTPException(status_code=500, detail="Claude returned invalid JSON format.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Claude API Pipeline execution failed: {str(e)}")


@app.get("/api/summary")
def get_summary():
    reviews = get_all_reviews()
    analyzed = get_all_analyzed()
    
    total = len(reviews)
    bot_count = sum(1 for r in reviews if r.get("is_bot", False))
    dup_count = sum(1 for r in reviews if r.get("is_duplicate", False))
    
    valid_analyzed = [r for r in analyzed if r.get("sentiment_label")]
    total_valid = len(valid_analyzed)
    
    pos_count = sum(1 for r in valid_analyzed if r.get("sentiment_label") == "positive")
    neg_count = sum(1 for r in valid_analyzed if r.get("sentiment_label") == "negative")
    
    pos_pct = round(pos_count / total_valid * 100) if total_valid > 0 else 0
    neg_pct = round(neg_count / total_valid * 100) if total_valid > 0 else 0
    
    issue_counts = Counter(r.get("primary_issue") for r in valid_analyzed if r.get("primary_issue"))
    top_issues = [iss for iss, _ in issue_counts.most_common(3)]
    
    trends = get_trends()
    top_trend = "None"
    if trends:
        t = trends[0]
        top_trend = f"{t.get('issue')} ({t.get('trend_type')} with {t.get('delta_pct')}% shift)"
        
    p1_ticket_str = "None identified"
    try:
        tickets = get_root_cause()
        if tickets:
            p1s = [t for t in tickets if str(t.get("priority", "")).upper() == "P1"]
            highest = p1s[0] if p1s else tickets[0]
            p1_ticket_str = f"[{highest.get('priority')}] {highest.get('ticket_title')}: {highest.get('root_cause')}"
    except Exception:
        pass
        
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key or api_key == "your_key_here":
        raise HTTPException(status_code=500, detail="ANTHROPIC_API_KEY environment variable is missing or placeholder.")
        
    client = anthropic.Anthropic(api_key=api_key)
    
    try:
        response = client.messages.create(
            model="claude-sonnet-4-20250514",
            max_tokens=1500,
            system="You are a senior product analyst writing for a VP of Product. Be direct and data-driven. Respond in JSON only.",
            messages=[{
                "role": "user",
                "content": f"""
Reviews analyzed: {total} (Bots flagged: {bot_count}, Duplicates masked: {dup_count})
Sentiment: {pos_pct}% positive, {neg_pct}% negative
Top issues: {', '.join(top_issues) if top_issues else 'None'}
Biggest trend: {top_trend}
Critical ticket: {p1_ticket_str}

Generate executive summary JSON:
{{
  "headline": "one punchy sentence under 15 words",
  "key_findings": ["finding 1", "finding 2", "finding 3"],
  "urgent_flags": ["flag 1", "flag 2"],
  "recommended_actions": ["action 1", "action 2", "action 3"]
}}
"""
            }]
        )
        
        content = response.content[0].text.strip()
        
        if content.startswith("```json"):
            content = content[7:]
        elif content.startswith("```"):
            content = content[3:]
            
        if content.endswith("```"):
            content = content[:-3]
            
        content = content.strip()
        summary = json.loads(content)
        
        return summary
        
    except json.JSONDecodeError:
        raise HTTPException(status_code=500, detail="Claude returned invalid JSON format for summary.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Claude mapping failed for summary generator: {str(e)}")
