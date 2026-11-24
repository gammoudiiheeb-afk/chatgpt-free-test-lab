"""Compatibility command: verify every tracked studio file against release v0.4.4."""
import os
import sys
sys.path.insert(0, os.path.dirname(__file__))
from version_guard import verify_installed

result = verify_installed(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for entry in result['issues'][:30]:
    print('MISMATCH  ' + entry['path'] + ' (' + entry['reason'] + ')')
print(f"{max(0, result['files_tracked'] - len(result['issues']))}/{result['files_tracked']} files verified — {result['status']}")
sys.exit(0 if result['status']=='PASS' else 1)
