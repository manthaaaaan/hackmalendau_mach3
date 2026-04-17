from typing import List, Dict, Any

# In-memory stores
reviews_store: Dict[str, Dict[str, Any]] = {}       # raw ingested reviews
analyzed_store: Dict[str, Dict[str, Any]] = {}      # ML processed results

# Each review in reviews_store should have:
# review_id, product_category, product_name, review_text, 
# rating, date, reviewer_id, is_duplicate, is_bot, language

# Each entry in analyzed_store should have:
# review_id, sentiment_label, sentiment_score, 
# issues (list of {label, score}), 
# locations (list of strings), 
# is_sarcastic, is_ambiguous, primary_issue, primary_location

def save_review(review: dict) -> None:
    """Save a raw review to the store."""
    review_id = review.get("review_id")
    if review_id is None:
        raise ValueError("Review must have a 'review_id'")
    reviews_store[review_id] = review

def get_all_reviews() -> List[dict]:
    """Retrieve all raw reviews."""
    return list(reviews_store.values())

def save_analyzed(result: dict) -> None:
    """Save an analyzed review result to the store."""
    review_id = result.get("review_id")
    if review_id is None:
        raise ValueError("Analyzed result must have a 'review_id'")
    analyzed_store[review_id] = result

def get_all_analyzed() -> List[dict]:
    """Retrieve all analyzed review results."""
    return list(analyzed_store.values())

def clear_all() -> None:
    """Clear all stored data. Useful for testing or resetting."""
    reviews_store.clear()
    analyzed_store.clear()
