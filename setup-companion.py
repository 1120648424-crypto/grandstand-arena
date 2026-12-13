"""Install local model assets in the project venv, outside the web root."""
import hashlib
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent / '.arena-ai' / 'model'
root.mkdir(parents=True, exist_ok=True)
repo = 'mlx-community/Qwen3-1.7B-4bit'
revision = 'fb864df34d7603411ea9f093ab6bb375db3bf7fa'
files = {'added_tokens.json','config.json','merges.txt','model.safetensors',
         'model.safetensors.index.json','special_tokens_map.json','tokenizer.json',
         'tokenizer_config.json','vocab.json'}
curl = ['curl','-fsSL','--proto','=https','--retry','2','--connect-timeout','12','--max-time','900']
url = f'https://www.modelscope.cn/api/v1/models/{repo}/repo/files?Revision={revision}&Recursive=true'
manifest = json.loads(subprocess.check_output([*curl,url]))['Data']['Files']
for item in manifest:
    name = item['Path']
    if name not in files:
        continue
    if name == 'model.safetensors' and item['Sha256'] != '0e86d9677e519323849eac1bc272caae88567a481ff188c431f70be543d9995f':
        raise ValueError('Unexpected model revision')
    dest = root / name
    def verified(path):
        if not path.exists() or path.stat().st_size != item['Size']:
            return False
        with path.open('rb') as data:
            return hashlib.file_digest(data,'sha256').hexdigest() == item['Sha256']
    if not verified(dest):
        tmp = root / (name+'.part')
        print('Downloading',name,flush=True)
        subprocess.run([*curl,f'https://www.modelscope.cn/models/{repo}/resolve/{revision}/{name}','-o',str(tmp)],check=True)
        if not verified(tmp):
            raise ValueError('Checksum mismatch: '+name)
        tmp.replace(dest)
    files.remove(name)
if files:
    raise RuntimeError('Missing model assets: '+str(files))
print('Model verified')
