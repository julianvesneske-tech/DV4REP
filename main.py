import webview
import json
import os
import sys
import uuid
from datetime import datetime

MATCHES_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'matches')
os.makedirs(MATCHES_DIR, exist_ok=True)


class Api:
    def save_match(self, match_json):
        """Save a match to a JSON file."""
        try:
            match = json.loads(match_json)
            if not match.get('id'):
                match['id'] = str(uuid.uuid4())
            match['lastModified'] = datetime.now().isoformat()
            filepath = os.path.join(MATCHES_DIR, f"{match['id']}.json")
            with open(filepath, 'w', encoding='utf-8') as f:
                json.dump(match, f, indent=2, ensure_ascii=False)
            return json.dumps({'success': True, 'id': match['id']})
        except Exception as e:
            return json.dumps({'success': False, 'error': str(e)})

    def load_match(self, match_id):
        """Load a match from a JSON file."""
        try:
            filepath = os.path.join(MATCHES_DIR, f"{match_id}.json")
            with open(filepath, 'r', encoding='utf-8') as f:
                data = json.load(f)
            return json.dumps({'success': True, 'match': data})
        except Exception as e:
            return json.dumps({'success': False, 'error': str(e)})

    def list_matches(self):
        """List all saved matches."""
        try:
            matches = []
            for filename in os.listdir(MATCHES_DIR):
                if filename.endswith('.json'):
                    filepath = os.path.join(MATCHES_DIR, filename)
                    with open(filepath, 'r', encoding='utf-8') as f:
                        data = json.load(f)
                    matches.append({
                        'id': data.get('id', filename[:-5]),
                        'date': data.get('date', ''),
                        'homeTeam': data.get('homeTeam', {}).get('name', 'Unknown'),
                        'awayTeam': data.get('awayTeam', {}).get('name', 'Unknown'),
                        'lastModified': data.get('lastModified', ''),
                        'sets': data.get('sets', []),
                    })
            matches.sort(key=lambda m: m.get('lastModified', ''), reverse=True)
            return json.dumps({'success': True, 'matches': matches})
        except Exception as e:
            return json.dumps({'success': False, 'error': str(e)})

    def delete_match(self, match_id):
        """Delete a match file."""
        try:
            filepath = os.path.join(MATCHES_DIR, f"{match_id}.json")
            if os.path.exists(filepath):
                os.remove(filepath)
            return json.dumps({'success': True})
        except Exception as e:
            return json.dumps({'success': False, 'error': str(e)})

    def export_csv(self, match_id):
        """Export match stats as CSV - opens save dialog."""
        try:
            filepath = os.path.join(MATCHES_DIR, f"{match_id}.json")
            with open(filepath, 'r', encoding='utf-8') as f:
                data = json.load(f)
            return json.dumps({'success': True, 'match': data})
        except Exception as e:
            return json.dumps({'success': False, 'error': str(e)})

    def save_code_settings(self, settings_json):
        """Save custom code settings."""
        try:
            settings = json.loads(settings_json)
            filepath = os.path.join(MATCHES_DIR, '_code_settings.json')
            with open(filepath, 'w', encoding='utf-8') as f:
                json.dump(settings, f, indent=2, ensure_ascii=False)
            return json.dumps({'success': True})
        except Exception as e:
            return json.dumps({'success': False, 'error': str(e)})

    def load_code_settings(self):
        """Load custom code settings."""
        try:
            filepath = os.path.join(MATCHES_DIR, '_code_settings.json')
            if os.path.exists(filepath):
                with open(filepath, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                return json.dumps({'success': True, 'settings': data})
            return json.dumps({'success': True, 'settings': None})
        except Exception as e:
            return json.dumps({'success': False, 'error': str(e)})


if __name__ == '__main__':
    api = Api()
    web_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'web')

    window = webview.create_window(
        'DataVolley Scout',
        url=os.path.join(web_dir, 'index.html'),
        js_api=api,
        width=1280,
        height=800,
        min_size=(1024, 600),
        resizable=True,
    )

    webview.start(debug=False)
