from collections import defaultdict

def build_issue_region_matrix(analyzed_results: list) -> dict:
    """
    Builds a matrix counting issues per region and finding a _total count.
    """
    matrix = defaultdict(lambda: defaultdict(int))
    
    for res in analyzed_results:
        issues = res.get("issues", [])
        loc = res.get("primary_location") or "Unknown"
        
        for issue in issues:
            if issue.get("score", 0) > 0.25:
                label = issue.get("label")
                if label:
                    matrix[label][loc] += 1
                    matrix[label]["_total"] += 1
                    
    return {k: dict(v) for k, v in matrix.items()}


def build_category_matrix(reviews: list, analyzed: list) -> dict:
    """
    Joins raw reviews and analyzed results on review_id.
    Builds count of primary_issue per product_category.
    """
    matrix = defaultdict(lambda: defaultdict(int))
    
    review_map = {r.get("review_id"): r for r in reviews if r.get("review_id")}
    
    for res in analyzed:
        rid = res.get("review_id")
        primary_issue = res.get("primary_issue")
        
        if rid in review_map and primary_issue:
            category = review_map[rid].get("product_category") or "UnknownCategory"
            matrix[category][primary_issue] += 1
            
    return {k: dict(v) for k, v in matrix.items()}


def detect_patterns(matrix: dict) -> list:
    """
    Analyzes the issue-region matrix to detect if an issue is regional,
    product-wide, or isolated.
    """
    patterns = []
    
    for issue, counts in matrix.items():
        total = counts.get("_total", 0)
        
        if total < 3:
            pattern_type = "isolated"
            dominant_region = None
            top_pct = 0.0
        else:
            # Gather region counts excluding '_total'
            regions = {k: v for k, v in counts.items() if k != "_total"}
            
            if not regions:
                continue
                
            best_region, max_count = max(regions.items(), key=lambda x: x[1])
            top_pct = max_count / total if total > 0 else 0
            
            if top_pct > 0.5:
                pattern_type = "regional"
                dominant_region = best_region
            else:
                pattern_type = "product_wide"
                dominant_region = None
                
        patterns.append({
            "issue": issue,
            "pattern_type": pattern_type,
            "dominant_region": dominant_region,
            "count": total,
            "top_region_pct": top_pct
        })
        
    return patterns


def format_for_claude(patterns: list, trends: list) -> str:
    """
    Converts patterns and trends into a formatted readable string block.
    """
    trend_map = {}
    if trends:
        for t in trends:
            if isinstance(t, dict):
                iss = t.get("issue")
                if iss:
                    trend_map[iss] = t.get("trend", "UNKNOWN")

    out = []
    for i, pat in enumerate(patterns, start=1):
        issue = pat.get("issue", "Unknown")
        ptype = pat.get("pattern_type", "Unknown")
        reg = pat.get("dominant_region") or "N/A"
        count = pat.get("count", 0)
        pct = pat.get("top_region_pct", 0.0) * 100
        
        # Fallbacks for trends
        trend_val = trend_map.get(issue)
        if trend_val is None:
            if trends and isinstance(trends[0], str) and (i - 1) < len(trends):
                trend_val = trends[i - 1]
            else:
                trend_val = "UNKNOWN"
                
        line = (f"PATTERN {i}: "
                f"Issue={issue} | "
                f"Type={ptype} | "
                f"Region={reg} | "
                f"Count={count} | "
                f"{int(pct)}% concentration | "
                f"Trend={trend_val}")
        out.append(line)
        
    return "\n".join(out)
