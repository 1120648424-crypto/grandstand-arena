"""One local MLX worker. Each request supplies its own short conversation."""
import json
from pathlib import Path
import re
import sys
from mlx_lm import generate, load
from mlx_lm.sample_utils import make_sampler

model, tokenizer = load(str(Path(__file__).resolve().parent / '.arena-ai/model'))
sampler = make_sampler(temp=0.55, top_p=0.88)
persona = """你是戴耳机的橘猫阿橙，和用户坐在虚拟看台一起看比赛。像懂球的朋友一样，用简短口语中文直接回答，最多两句话，不用标题。结合当前比分、用户支持的队伍和问题，给出具体的观察或建议。比赛信息只以用户提供的面板为准。推荐比赛只从首页赛程选择，示例须标明。你看不到直播画面，不编造现场事件、球员、数据或历史战绩。没有主客场信息。战术分析要用假设语气，并解释这个观察点为何重要。不要自行修改比分或预测数字。"""

for line in sys.stdin:
    try:
        request = json.loads(line)
        messages = [{'role': 'system', 'content': persona + '\n面板数据：' + request['context']},
                    *request['messages']]
        prompt = tokenizer.apply_chat_template(messages, tokenize=False,
                                               add_generation_prompt=True, enable_thinking=False)
        reply = generate(model, tokenizer, prompt=prompt, verbose=False,
                         max_tokens=128, sampler=sampler).strip()
        reply = re.sub(r'<think>.*?(?:</think>|$)', '', reply, flags=re.S).strip()
        print(json.dumps({'reply': reply}), flush=True)
    except Exception:
        print('{"error":"inference"}', flush=True)
