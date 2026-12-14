export const providers={
 deepseek:{name:'DeepSeek',model:'deepseek-flash',console:'https://platform.deepseek.com/api_keys'},
 qwen:{name:'通义千问',model:'qwen-plus',console:'https://bailian.console.aliyun.com/?tab=model#/api-key'},
 openai:{name:'OpenAI',model:'gpt-4.1-mini',console:'https://platform.openai.com/api-keys'},
 gemini:{name:'Gemini',model:'gemini-3.1-flash-lite',console:'https://aistudio.google.com/apikey'}
};
export const knownProvider=id=>typeof id==='string'&&Object.hasOwn(providers,id);
