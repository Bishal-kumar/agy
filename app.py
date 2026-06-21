import re
import time
import urllib.request
import logging
from flask import Flask, render_template, jsonify, request
import requests
from bs4 import BeautifulSoup

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_TTL = 300  # 5 minutes cache

def fetch_and_parse_feed(force_refresh=False):
    global cache
    now = time.time()
    
    # Return cache if available and not expired
    if not force_refresh and cache["data"] is not None and (now - cache["last_fetched"]) < CACHE_TTL:
        logger.info("Returning cached release notes")
        return cache["data"]
        
    logger.info("Fetching fresh release notes from Google Cloud")
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        xml_content = response.content
    except Exception as e:
        logger.error(f"Error fetching feed: {e}")
        # Return stale cache if error occurs, else raise
        if cache["data"] is not None:
            logger.info("Returning stale cache due to fetch failure")
            return cache["data"]
        raise Exception(f"Failed to retrieve feed: {str(e)}")

    try:
        soup = BeautifulSoup(xml_content, "xml")
        entries = soup.find_all("entry")
        
        parsed_notes = []
        
        for entry in entries:
            date_str = entry.find("title").text.strip() if entry.find("title") else "Unknown Date"
            link_el = entry.find("link")
            # Link could be an attribute href or sub-text, in Atom it's href in <link rel="..." href="..."/>
            link_href = link_el.get("href", "") if link_el else ""
            
            # Make sure the link is absolute
            if link_href.startswith("/"):
                link_href = "https://cloud.google.com" + link_href
                
            updated_str = entry.find("updated").text.strip() if entry.find("updated") else ""
            content_el = entry.find("content")
            
            if not content_el:
                continue
                
            content_html = content_el.text
            content_soup = BeautifulSoup(content_html, "html.parser")
            
            # Find all category headings (usually <h3>)
            h3s = content_soup.find_all("h3")
            if not h3s:
                # If there are no h3 markers, treat the whole body as "General" or "Announcement"
                text_content = content_soup.get_text().strip()
                # Absolute-ify links inside content
                for a in content_soup.find_all("a"):
                    if a.get("href") and a["href"].startswith("/"):
                        a["href"] = "https://cloud.google.com" + a["href"]
                        
                parsed_notes.append({
                    "date": date_str,
                    "updated": updated_str,
                    "link": link_href,
                    "category": "Announcement",
                    "content": str(content_soup).strip(),
                    "text": text_content
                })
                continue
                
            for h3 in h3s:
                category = h3.text.strip()
                
                # Gather all siblings until the next h3
                sibling_content = []
                sibling = h3.next_sibling
                while sibling and sibling.name != "h3":
                    sibling_content.append(str(sibling))
                    sibling = sibling.next_sibling
                    
                sub_html = "".join(sibling_content).strip()
                sub_soup = BeautifulSoup(sub_html, "html.parser")
                
                # Absolute-ify relative URLs inside content
                for a in sub_soup.find_all("a"):
                    if a.get("href") and a["href"].startswith("/"):
                        a["href"] = "https://cloud.google.com" + a["href"]
                
                cleaned_html = str(sub_soup).strip()
                
                # Extract clean text for Twitter preview (e.g. without tags, but preserving spacing)
                # Keep links in text format if helpful, or clean text
                # We can replace anchor tags with their text followed by [URL] or just clean text
                # Let's make a readable text format for tweeting:
                text_soup = BeautifulSoup(sub_html, "html.parser")
                for a in text_soup.find_all("a"):
                    href = a.get("href", "")
                    if href.startswith("/"):
                        href = "https://cloud.google.com" + href
                    if href:
                        # Append URL in parentheses
                        a.replace_with(f"{a.text} ({href})")
                
                text_content = text_soup.get_text().strip()
                # Clean up excess whitespace
                text_content = re.sub(r'\s+', ' ', text_content)
                
                parsed_notes.append({
                    "date": date_str,
                    "updated": updated_str,
                    "link": link_href,
                    "category": category,
                    "content": cleaned_html,
                    "text": text_content
                })
                
        # Cache results
        cache["data"] = parsed_notes
        cache["last_fetched"] = now
        return parsed_notes
        
    except Exception as e:
        logger.error(f"Error parsing feed XML: {e}")
        raise Exception(f"Failed to parse feed data: {str(e)}")

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/release-notes")
def get_release_notes():
    force = request.args.get("force", "false").lower() == "true"
    try:
        notes = fetch_and_parse_feed(force_refresh=force)
        return jsonify({"success": True, "notes": notes})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=8080)
