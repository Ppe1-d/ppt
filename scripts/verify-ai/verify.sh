#!/bin/bash
# /api/ai 回归测试：用本地假供应商验证接口契约、流式增量解析、类型校正与错误映射。
# 不消耗任何真实额度。用法：bash scripts/verify-ai/verify.sh
set -u
export NO_PROXY=127.0.0.1,localhost
export no_proxy="$NO_PROXY"

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$SCRIPT_DIR/../.." && pwd)
TMP=$(mktemp -d)
PORT=3110
FAKE_PORT=18080

unset DEEPSEEK_API_KEY OPENAI_API_KEY MOONSHOT_API_KEY ZHIPU_API_KEY DASHSCOPE_API_KEY
export DEEPSEEK_BASE_URL=http://127.0.0.1:$FAKE_PORT/v1
export OLLAMA_BASE_URL=http://127.0.0.1:$FAKE_PORT/v1
export ZHIPU_BASE_URL=http://127.0.0.1:$FAKE_PORT/v1
export TAVILY_BASE_URL=http://127.0.0.1:$FAKE_PORT/search
# 不设 DATABASE_URL：走本地文件存储，验证无数据库也能跑
unset DATABASE_URL
export DATA_DIR="$TMP/data"

export PORT=$PORT

cd "$TMP" || exit 1

js() { printf '%s' "$1" > "$2"; }

js '{"provider":"deepseek","apiKey":"test-key","messages":[{"role":"user","content":"用一个词回答"}]}' p_chat.json
js '{"provider":"deepseek","messages":[{"role":"user","content":"头传密钥"}]}' p_header.json
js '{"provider":"deepseek","apiKey":"test-key","model":"deepseek-reasoner","messages":[{"role":"user","content":"模型"}]}' p_model.json
js '{"provider":"deepseek","messages":[{"role":"user","content":"hi"}]}' p_nokey.json
js '{"provider":"nope","apiKey":"x","messages":[{"role":"user","content":"hi"}]}' p_unknown.json
js '{"provider":"deepseek","apiKey":"wrong","messages":[{"role":"user","content":"hi"}]}' p_wrongkey.json
js '{"provider":"ollama","messages":[{"role":"user","content":"本地"}]}' p_ollama.json
js '{"provider":"deepseek","apiKey":"test-key","stream":true,"messages":[{"role":"user","content":"流式测试"}]}' p_stream.json

js '{"provider":"deepseek","apiKey":"test-key","outlineText":"一、市场背景\n1. 行业增长"}' g_ok.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"FENCE 一、市场背景"}' g_fence.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"BADJSON 一、市场背景"}' g_bad.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"EMPTYSLIDES 一、市场背景"}' g_empty.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"WRONGTYPE 一、市场背景"}' g_wrongtype.json
js '{"provider":"deepseek","outlineText":"一、市场背景"}' g_nokey.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"a","maxSlides":2}' g_limit.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"DENSE 密集内容"}' g_dense.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"TYPEMISMATCH 数据"}' g_mismatch.json
js '{"provider":"deepseek","apiKey":"test-key","style":"creative","outlineText":"一、市场背景"}' g_stream.json
js '{"provider":"deepseek","apiKey":"test-key","style":"creative","outlineText":"STYLEECHO 回声"}' g_stream_style.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"TYPEMISMATCH 数据"}' g_stream_mismatch.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"T7LONG 金句"}' g_stream_t7.json
js '{"provider":"deepseek","apiKey":"test-key","maxSlides":2,"outlineText":"一、市场背景"}' g_stream_limit.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"STRESS 花括号"}' g_stream_stress.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"BADJSON 一、市场背景"}' g_stream_bad.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"MONOTYPE 重复版式"}' g_monotype.json
js '{"provider":"deepseek","apiKey":"test-key"}' m_ok.json
js '{"provider":"deepseek"}' m_nokey.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"GRAPHIC 图形"}' g_graphic.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"GRAPHICPROMPT 提示词"}' g_gprompt.json
js '{"provider":"zhipu","apiKey":"test-key","slides":[{"id":"s1","title":"市场背景","bullets":["a","b"],"contentType":"T2","layout":null,"graphic":null},{"id":"s2","title":"核心痛点","bullets":["c","d","e"],"contentType":"T2","layout":null,"graphic":null},{"id":"s3","title":"下一步","bullets":["f","g"],"contentType":"T8","layout":null,"graphic":null}],"images":[{"index":0,"dataUrl":"data:image/jpeg;base64,AAAA"},{"index":1,"dataUrl":"data:image/jpeg;base64,BBBB"},{"index":2,"dataUrl":"data:image/jpeg;base64,CCCC"}]}' r_vision.json
js '{"provider":"deepseek","apiKey":"test-key","slides":[{"id":"s1","title":"市场背景","bullets":["a","b"],"contentType":"T2","layout":null,"graphic":null}],"images":[{"index":0,"dataUrl":"data:image/jpeg;base64,AAAA"}]}' r_text.json
js '{"provider":"deepseek","apiKey":"test-key","forceVision":true,"slides":[{"id":"s1","title":"市场背景","bullets":["a","b"],"contentType":"T2","layout":null,"graphic":null}],"images":[{"index":0,"dataUrl":"data:image/jpeg;base64,AAAA"}]}' r_force.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"DIVERSE 版式"}' g_diverse.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"CARDS 卡片"}' g_cards.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"EMPHASIS 层级"}' g_emph.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"REFTEST 背景","references":"2025 年营收 12.4 亿元"}' g_ref.json
js '{"provider":"tavily","apiKey":"test-key","query":"市场规模","count":2}' s_ok.json
js '{"provider":"tavily","query":"市场规模"}' s_nokey.json
js '{"name":"测试项目","outlineText":"一、背景 1. 一条要点","slides":[],"themeId":"business-flow","aspect":"16:9","status":"draft"}' p_project.json
js '{"provider":"zhipu","apiKey":"test-key","maxPages":2,"slides":[{"id":"s1","title":"市场背景","bullets":["a","b"],"contentType":"T2","layout":null,"graphic":null},{"id":"s2","title":"痛点","bullets":["c","d","e"],"contentType":"T2","layout":null,"graphic":null},{"id":"s3","title":"下一步","bullets":["f","g"],"contentType":"T8","layout":null,"graphic":null}],"images":[{"index":0,"dataUrl":"data:image/jpeg;base64,AAAA"},{"index":1,"dataUrl":"data:image/jpeg;base64,BBBB"},{"index":2,"dataUrl":"data:image/jpeg;base64,CCCC"}]}' r_vision_limit.json
js '{"email":"teacher@example.com","password":"passw0rd123"}' p_reg1.json
js '{"email":"student@example.com","password":"passw0rd456"}' p_reg2.json
js '{"email":"teacher@example.com","password":"wrongpass123"}' p_badlogin.json
js '{"id":"campus-blue","name":"校园蓝","scene":"business","reason":"课程答辩","keywords":["课程"],"dataFriendly":true,"colors":{"primary":"#2563EB","secondary":"#1E293B","accent":"#7C3AED","background":"#F8FAFC","surface":"#FFFFFF","text":"#0F172A","textMuted":"#475569"},"fonts":{"title":"Microsoft YaHei","body":"Microsoft YaHei","stack":"\"Microsoft YaHei\", sans-serif"}}' p_theme.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"REFTEST 背景","search":{"provider":"tavily","apiKey":"test-key"}}' g_search.json
js '{"provider":"deepseek","apiKey":"test-key","outlineText":"一、背景","search":{"provider":"tavily"}}' g_search_nokey.json

node "$SCRIPT_DIR/fake-provider.js" > fake.log 2>&1 &
FAKE=$!
sleep 0.6

( cd "$REPO" && exec node --import tsx backend/server.ts ) > "$TMP/server.log" 2>&1 &
SRV=$!

cleanup() {
  kill $SRV $FAKE 2>/dev/null
  sleep 0.3
  kill -9 $SRV $FAKE 2>/dev/null
  if [ "${FAIL:-1}" -eq 0 ]; then rm -rf "$TMP"; else echo "测试日志保留于 $TMP"; fi
}
trap cleanup EXIT

for i in $(seq 1 60); do
  curl -s -o /dev/null "http://127.0.0.1:$PORT/api/ai/providers" && break
  sleep 0.5
done

B="http://127.0.0.1:$PORT"
PASS=0
FAIL=0

check() {
  if [ "$2" = "$3" ]; then echo "PASS  $1 = $2"; PASS=$((PASS+1));
  else echo "FAIL  $1: got [$2] want [$3]"; FAIL=$((FAIL+1)); fi
}
jget() { node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{const j=JSON.parse(d);const v=process.argv[1].split('.').reduce((o,k)=>o==null?o:o[k],j);console.log(v===undefined?'undefined':(typeof v==='object'?JSON.stringify(v):String(v)))}catch(e){console.log('PARSE_ERR:'+d.slice(0,100))}})" "$1"; }

echo '=== 1. 供应商列表 ==='
curl -s "$B/api/ai/providers" > r_list.json
check '数量' "$(jget 'data.length' < r_list.json)" '7'
check '含 gemini' "$(node -e "const j=require('./r_list.json');console.log(j.data.some(p=>p.id==='gemini'&&p.vision===true))")" 'true'
check 'deepseek 服务端未配密钥' "$(jget 'data.1.configured' < r_list.json)" 'false'
check 'deepseek 无视觉能力' "$(jget 'data.1.vision' < r_list.json)" 'false'
check 'ollama 无需密钥' "$(jget 'data.6.configured' < r_list.json)" 'true'

echo '=== 2. /chat 基本路径 ==='
curl -s -X POST "$B/api/ai/chat" -H 'Content-Type: application/json' --data-binary @p_chat.json > r_chat.json
check '中文往返' "$(jget 'data.content' < r_chat.json)" '收到：用一个词回答'
check '默认模型' "$(jget 'data.model' < r_chat.json)" 'deepseek-chat'
curl -s -X POST "$B/api/ai/chat" -H 'Content-Type: application/json' --data-binary @p_model.json > r_model.json
check '模型覆盖' "$(jget 'data.model' < r_model.json)" 'deepseek-reasoner'
curl -s -X POST "$B/api/ai/chat" -H 'Content-Type: application/json' -H 'Authorization: Bearer test-key' --data-binary @p_header.json > r_header.json
check '头部密钥' "$(jget 'data.content' < r_header.json)" '收到：头传密钥'

echo '=== 3. /chat 错误路径 ==='
code=$(curl -s -o r_nokey.json -w '%{http_code}' -X POST "$B/api/ai/chat" -H 'Content-Type: application/json' --data-binary @p_nokey.json)
check '无密钥 HTTP' "$code" '400'
check '无密钥 code' "$(jget 'error.code' < r_nokey.json)" 'MISSING_API_KEY'
code=$(curl -s -o r_unknown.json -w '%{http_code}' -X POST "$B/api/ai/chat" -H 'Content-Type: application/json' --data-binary @p_unknown.json)
check '未知供应商 HTTP' "$code" '400'
code=$(curl -s -o r_wrong.json -w '%{http_code}' -X POST "$B/api/ai/chat" -H 'Content-Type: application/json' --data-binary @p_wrongkey.json)
check '上游 401 -> 502' "$code" '502'
check '上游错误 code' "$(jget 'error.code' < r_wrong.json)" 'AI_UPSTREAM_ERROR'

echo '=== 4. ollama 无密钥 ==='
curl -s -X POST "$B/api/ai/chat" -H 'Content-Type: application/json' --data-binary @p_ollama.json > r_ollama.json
check '内容' "$(jget 'data.content' < r_ollama.json)" '收到：本地'

echo '=== 5. 流式 SSE ==='
curl -s -N -X POST "$B/api/ai/chat" -H 'Content-Type: application/json' --data-binary @p_stream.json > r_stream.txt
joined=$(node -e "const d=require('fs').readFileSync('r_stream.txt','utf8');const out=[];for(const l of d.split('\n')){const t=l.trim();if(!t.startsWith('data:'))continue;const p=t.slice(5).trim();if(p==='[DONE]'){out.push('<DONE>');continue}try{const j=JSON.parse(p);if(j.delta)out.push(j.delta);if(j.error)out.push('ERR:'+j.error)}catch{}}console.log(out.join(''))")
check 'SSE 拼接' "$joined" '流式响应成功<DONE>'

echo '=== 6. /generate 成功路径 ==='
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_ok.json > r_gen.json
check '页数' "$(jget 'data.slides.length' < r_gen.json)" '3'
check '首屏标题' "$(jget 'data.slides.0.title' < r_gen.json)" '市场背景'
check '首屏 contentType' "$(jget 'data.slides.0.contentType' < r_gen.json)" 'T2'
check 'id 已补全' "$(node -e "const j=require('./r_gen.json');console.log(j.data.slides.every(s=>typeof s.id==='string'&&s.id.length>0))")" 'true'
check 'density 已计算' "$(node -e "const j=require('./r_gen.json');console.log(j.data.slides.map(s=>s.density).join(','))")" 'sparse,sparse,sparse'
check 'evidence 标记' "$(jget 'data.slides.0.evidence' < r_gen.json)" 'AI 生成'
check 'alternatives 为空数组' "$(jget 'data.slides.0.alternatives' < r_gen.json)" '[]'
check 'layout 为 null' "$(jget 'data.slides.0.layout' < r_gen.json)" 'null'
check 'edited=false' "$(jget 'data.slides.0.edited' < r_gen.json)" 'false'
check 'provider 回填' "$(jget 'data.provider' < r_gen.json)" 'deepseek'
check 'style 回填' "$(jget 'data.style' < r_gen.json)" 'business'

echo '=== 7. /generate 容错 ==='
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_fence.json > r_fence.json
check '```json 围栏可解析' "$(jget 'data.slides.length' < r_fence.json)" '3'
code=$(curl -s -o r_bad.json -w '%{http_code}' -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_bad.json)
check '非 JSON -> 502' "$code" '502'
check '非 JSON code' "$(jget 'error.code' < r_bad.json)" 'AI_OUTPUT_INVALID'
code=$(curl -s -o r_empty.json -w '%{http_code}' -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_empty.json)
check '空数组 -> 502' "$code" '502'
code=$(curl -s -o r_wt.json -w '%{http_code}' -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_wrongtype.json)
check '非法 contentType -> 502' "$code" '502'
code=$(curl -s -o r_gnk.json -w '%{http_code}' -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_nokey.json)
check 'generate 无密钥 -> 400' "$code" '400'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_limit.json > r_limit.json
check 'maxSlides 生效' "$(jget 'data.slides.length' < r_limit.json)" '2'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_dense.json > r_dense.json
check 'dense 判定' "$(jget 'data.slides.0.density' < r_dense.json)" 'dense'
check 'dense 页 bullets 数' "$(jget 'data.slides.0.bullets.length' < r_dense.json)" '6'

echo '=== 8. 类型-内容一致性校正（非流式）==='
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_mismatch.json > r_mismatch.json
check 'T3 缺数字被降级' "$(jget 'data.slides.0.contentType' < r_mismatch.json)" 'T2'
check '记录 warnings' "$(node -e "const j=require('./r_mismatch.json');console.log(j.data.warnings.length>0)")" 'true'
check '原类型留在 alternatives' "$(jget 'data.slides.0.alternatives' < r_mismatch.json)" '["T3"]'

echo '=== 9. 流式生成 /generate/stream ==='
curl -s -N -X POST "$B/api/ai/generate/stream" -H 'Content-Type: application/json' --data-binary @g_stream.json > r_s1.txt
node "$SCRIPT_DIR/summarize.js" r_s1.txt > s1.json
check 'SSE 页数' "$(jget 'slides' < s1.json)" '3'
check 'SSE done.count' "$(jget 'doneCount' < s1.json)" '3'
check 'SSE 无错误' "$(jget 'errors' < s1.json)" '[]'

curl -s -N -X POST "$B/api/ai/generate/stream" -H 'Content-Type: application/json' --data-binary @g_stream_style.json > r_s2.txt
node "$SCRIPT_DIR/summarize.js" r_s2.txt > s2.json
check 'style=creative 传入模型' "$(jget 'firstTitle' < s2.json)" '创意营销'

curl -s -N -X POST "$B/api/ai/generate/stream" -H 'Content-Type: application/json' --data-binary @g_stream_mismatch.json > r_s3.txt
node "$SCRIPT_DIR/summarize.js" r_s3.txt > s3.json
check '流式类型校正' "$(jget 'types' < s3.json)" '["T2"]'
check '流式输出 warning 事件' "$(node -e "const j=require('./s3.json');console.log(j.warnings>0)")" 'true'

curl -s -N -X POST "$B/api/ai/generate/stream" -H 'Content-Type: application/json' --data-binary @g_stream_t7.json > r_s4.txt
node "$SCRIPT_DIR/summarize.js" r_s4.txt > s4.json
check 'T7 超长被降级' "$(jget 'types' < s4.json)" '["T2"]'

curl -s -N -X POST "$B/api/ai/generate/stream" -H 'Content-Type: application/json' --data-binary @g_stream_limit.json > r_s5.txt
node "$SCRIPT_DIR/summarize.js" r_s5.txt > s5.json
check '流式 maxSlides 生效' "$(jget 'slides' < s5.json)" '2'
check '流式 done.count 同步' "$(jget 'doneCount' < s5.json)" '2'

curl -s -N -X POST "$B/api/ai/generate/stream" -H 'Content-Type: application/json' --data-binary @g_stream_stress.json > r_s6.txt
node "$SCRIPT_DIR/summarize.js" r_s6.txt > s6.json
check '字符串内含 } 与 ] 仍可解析' "$(jget 'firstTitle' < s6.json)" '含有}和]的标题'

curl -s -N -X POST "$B/api/ai/generate/stream" -H 'Content-Type: application/json' --data-binary @g_stream_bad.json > r_s7.txt
node "$SCRIPT_DIR/summarize.js" r_s7.txt > s7.json
check '流式非 JSON 发 error 事件' "$(node -e "const j=require('./s7.json');console.log(j.errors.length>0)")" 'true'
check '流式非 JSON 无页面' "$(jget 'slides' < s7.json)" '0'

echo '=== 10. 模型拉取 ==='
curl -s -X POST "$B/api/ai/models" -H 'Content-Type: application/json' --data-binary @m_ok.json > r_models.json
check '模型数量' "$(jget 'data.models.length' < r_models.json)" '2'
check '模型已排序' "$(jget 'data.models' < r_models.json)" '["deepseek-chat","deepseek-reasoner"]'
code=$(curl -s -o r_models_nokey.json -w '%{http_code}' -X POST "$B/api/ai/models" -H 'Content-Type: application/json' --data-binary @m_nokey.json)
check '无密钥拉取 -> 400' "$code" '400'

echo '=== 11. 耗时与丰富度告警 ==='
check '记录 durationMs' "$(node -e "const j=require('./r_gen.json');console.log(typeof j.data.durationMs==='number'&&j.data.durationMs>=0)")" 'true'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_monotype.json > r_mono.json
check '同类型过半告警' "$(node -e "const j=require('./r_mono.json');console.log(j.data.warnings.some(w=>w.includes('都是 T2')))")" 'true'
check '同版式告警' "$(node -e "const j=require('./r_mono.json');console.log(j.data.warnings.some(w=>w.includes('版式')))")" 'true'

echo '=== 12. 图形库接线 ==='
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_gprompt.json > r_gprompt.json
check 'prompt 含图形清单' "$(jget 'data.slides.0.title' < r_gprompt.json)" '含图形清单'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_graphic.json > r_graphic.json
check '槽位匹配的图形保留' "$(jget 'data.slides.0.graphic' < r_graphic.json)" 'steps-4'
check '两槽图形保留' "$(jget 'data.slides.1.graphic' < r_graphic.json)" 'vs-compare'
check '槽位不匹配被丢弃' "$(jget 'data.slides.2.graphic' < r_graphic.json)" 'null'
check '未实现图形被丢弃' "$(jget 'data.slides.3.graphic' < r_graphic.json)" 'null'
check '未知图形被丢弃' "$(jget 'data.slides.4.graphic' < r_graphic.json)" 'null'
check '槽位告警' "$(node -e "const j=require('./r_graphic.json');console.log(j.data.warnings.some(w=>w.includes('需要 3-3 条要点')||w.includes('需要 3 条要点')))")" 'true'
check '未实现告警' "$(node -e "const j=require('./r_graphic.json');console.log(j.data.warnings.some(w=>w.includes('尚未实现渲染')))")" 'true'
check '未知图形告警' "$(node -e "const j=require('./r_graphic.json');console.log(j.data.warnings.some(w=>w.includes('未知图形')))")" 'true'

echo '=== 13. 二轮视觉复核 ==='
curl -s -X POST "$B/api/ai/refine" -H 'Content-Type: application/json' --data-binary @r_text.json > r_refine_text.json
check '纯文本供应商被跳过' "$(jget 'data.skipped' < r_refine_text.json)" 'true'
check '跳过时保留初版说明' "$(node -e "const j=require('./r_refine_text.json');console.log(typeof j.data.reason==='string'&&j.data.reason.length>0)")" 'true'
curl -s -X POST "$B/api/ai/refine" -H 'Content-Type: application/json' --data-binary @r_vision.json > r_refine.json
check '视觉供应商不跳过' "$(jget 'data.skipped' < r_refine.json)" 'false'
check '复核页数' "$(jget 'data.reviewed' < r_refine.json)" '3'
check '合法补丁保留' "$(jget 'data.patches.length' < r_refine.json)" '1'
check '补丁指向第 0 页' "$(jget 'data.patches.0.index' < r_refine.json)" '0'
check '补丁内容生效' "$(jget 'data.patches.0.bullets' < r_refine.json)" '["改后要点一","改后要点二"]'
check '非法类型补丁被丢' "$(node -e "const j=require('./r_refine.json');console.log(!j.data.patches.some(p=>p.index===1))")" 'true'
check '槽位不符图形被丢' "$(node -e "const j=require('./r_refine.json');console.log(!j.data.patches.some(p=>p.index===2))")" 'true'
curl -s -X POST "$B/api/ai/refine" -H 'Content-Type: application/json' --data-binary @r_vision_limit.json > r_reflimit.json
check 'maxPages 限制送审页数' "$(jget 'data.reviewed' < r_reflimit.json)" '2'
check '统计未送审页数' "$(jget 'data.skippedPages' < r_reflimit.json)" '1'
check '记录被丢弃原因' "$(node -e "const j=require('./r_refine.json');console.log(j.data.warnings.length>=2)")" 'true'

echo '=== 14. 版式与字号层级 ==='
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_diverse.json > r_diverse.json
check '纯文字页版式不再单一' "$(node -e "const j=require('./r_diverse.json');const l=j.data.slides.map(s=>s.layout);console.log(new Set(l).size>=2)")" 'true'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_cards.json > r_cards.json
check '模型指定 cards 被保留' "$(jget 'data.slides.0.layout' < r_cards.json)" 'cards'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_emph.json > r_emph.json
check 'emphasis 透传' "$(jget 'data.slides.0.emphasis' < r_emph.json)" '["key","muted","normal"]'
curl -s -X POST "$B/api/ai/refine" -H 'Content-Type: application/json' --data-binary @r_force.json > r_force_out.json
check '强制视觉覆盖生效' "$(jget 'data.skipped' < r_force_out.json)" 'false'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_ref.json > r_ref.json
check '参考资料进入 prompt' "$(jget 'data.slides.0.title' < r_ref.json)" '含参考资料'

echo '=== 15. 联网检索 ==='
curl -s "$B/api/ai/search/providers" > r_sp.json
check '搜索源数量' "$(jget 'data.length' < r_sp.json)" '4'
curl -s -X POST "$B/api/ai/search" -H 'Content-Type: application/json' --data-binary @s_ok.json > r_search.json
check '检索结果数' "$(jget 'data.hits.length' < r_search.json)" '2'
check '首条带来源 URL' "$(jget 'data.hits.0.url' < r_search.json)" 'https://example.com/a'
code=$(curl -s -o r_search_nokey.json -w '%{http_code}' -X POST "$B/api/ai/search" -H 'Content-Type: application/json' --data-binary @s_nokey.json)
check '搜索无密钥 -> 400' "$code" '400'
check '搜索无密钥 code' "$(jget 'error.code' < r_search_nokey.json)" 'MISSING_SEARCH_KEY'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_search.json > r_gsearch.json
check '检索结果进入参考资料' "$(jget 'data.slides.0.title' < r_gsearch.json)" '含检索结果'
check '返回来源列表' "$(node -e "const j=require('./r_gsearch.json');console.log(Array.isArray(j.data.sources)&&j.data.sources.length>0)")" 'true'
curl -s -X POST "$B/api/ai/generate" -H 'Content-Type: application/json' --data-binary @g_search_nokey.json > r_gsnk.json
check '检索失败不阻断生成' "$(node -e "const j=require('./r_gsnk.json');console.log(j.success===true&&j.data.slides.length>0)")" 'true'

echo '=== 16. 账号与项目隔离 ==='
reg1=$(curl -s -X POST "$B/api/auth/register" -H 'Content-Type: application/json' --data-binary @p_reg1.json)
t1=$(echo "$reg1" | jget 'data.token')
check '注册首个用户为 admin' "$(echo "$reg1" | jget 'data.user.role')" 'admin'
reg2=$(curl -s -X POST "$B/api/auth/register" -H 'Content-Type: application/json' --data-binary @p_reg2.json)
t2=$(echo "$reg2" | jget 'data.token')
check '第二个用户为 user' "$(echo "$reg2" | jget 'data.user.role')" 'user'
check 'me 返回邮箱' "$(curl -s "$B/api/auth/me" -H "Authorization: Bearer $t1" | jget 'data.user.email')" 'teacher@example.com'
code=$(curl -s -o /tmp/r_badlogin.json -w '%{http_code}' -X POST "$B/api/auth/login" -H 'Content-Type: application/json' --data-binary @p_badlogin.json)
check '错误密码 401' "$code" '401'
code=$(curl -s -o /dev/null -w '%{http_code}' "$B/api/projects")
check '未登录访问项目 401' "$code" '401'
created=$(curl -s -X POST "$B/api/projects" -H 'Content-Type: application/json' -H "Authorization: Bearer $t1" --data-binary @p_project.json)
pid=$(echo "$created" | jget 'data.id')
check '创建项目返回 id' "$(echo "$created" | jget 'data.name')" '测试项目'
check '项目列表非空' "$(curl -s "$B/api/projects" -H "Authorization: Bearer $t1" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const j=JSON.parse(d);console.log(Array.isArray(j.data)&&j.data.length>=1)})")" 'true'
check '按 id 读取' "$(curl -s "$B/api/projects/$pid" -H "Authorization: Bearer $t1" | jget 'data.id')" "$pid"
check '他人看不到该项目' "$(curl -s "$B/api/projects" -H "Authorization: Bearer $t2" | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const j=JSON.parse(d);console.log(!j.data.some(p=>p.name==='测试项目'))})")" 'true'
check '标记导出累加' "$(curl -s -X POST "$B/api/projects/$pid/exported" -H "Authorization: Bearer $t1" | jget 'data.exportCount')" '1'
check '删除项目' "$(curl -s -X DELETE "$B/api/projects/$pid" -H "Authorization: Bearer $t1" | jget 'data.id')" "$pid"
check '数据文件已写入' "$(node -e "console.log(require('fs').existsSync(process.env.DATA_DIR + '/projects.json'))")" 'true'

echo '=== 17. 主题模板库 ==='
check '普通用户看不到模板前为空' "$(curl -s "$B/api/templates/themes" -H "Authorization: Bearer $t2" | jget 'data.length')" '0'
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$B/api/templates/themes" -H 'Content-Type: application/json' -H "Authorization: Bearer $t2" --data-binary @p_theme.json)
check '普通用户上传模板 403' "$code" '403'
code=$(curl -s -o /tmp/r_tpl.json -w '%{http_code}' -X POST "$B/api/templates/themes" -H 'Content-Type: application/json' -H "Authorization: Bearer $t1" --data-binary @p_theme.json)
check '管理员上传模板 201' "$code" '201'
check '模板 id' "$(cat /tmp/r_tpl.json | jget 'data.theme.id')" 'campus-blue'
check '普通用户能看到启用模板' "$(curl -s "$B/api/templates/themes" -H "Authorization: Bearer $t2" | jget 'data.length')" '1'
curl -s -X PATCH "$B/api/templates/themes/campus-blue" -H 'Content-Type: application/json' -H "Authorization: Bearer $t1" -d '{"enabled":false}' > /dev/null
check '停用后普通用户看不到' "$(curl -s "$B/api/templates/themes" -H "Authorization: Bearer $t2" | jget 'data.length')" '0'
check '管理员仍能看到' "$(curl -s "$B/api/templates/themes" -H "Authorization: Bearer $t1" | jget 'data.length')" '1'
code=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$B/api/templates/themes/campus-blue" -H "Authorization: Bearer $t1")
check '删除模板 200' "$code" '200'

echo "=== 结果: PASS=$PASS FAIL=$FAIL ==="
[ "$FAIL" -eq 0 ] || { echo '=== 后端日志 ==='; tail -20 "$TMP/server.log" 2>/dev/null; exit 1; }
