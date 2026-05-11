# Commands

These root examples use public HTTP endpoints so `cmdmark` works immediately
after install. They assume `curl` and `jq` are available. The SQLite examples in
`examples/COMMANDS.md` show local files and updates.

<!-- cmd:github-repo -->
<!-- param:owner openai|nodejs|vercel|<custom> -->
<!-- param:repo openai-node|node|next.js|<custom> -->
```sh
curl -sS "https://api.github.com/repos/{{owner}}/{{repo}}" \
  | jq '{full_name, description, stars: .stargazers_count, language, url: .html_url}'
```
<!-- /cmd -->

<!-- cmd:github-issues -->
<!-- param:owner openai|nodejs|vercel|<custom> -->
<!-- param:repo openai-node|node|next.js|<custom> -->
<!-- param:state open|closed|all -->
<!-- param:limit 5|10|25|50|<custom> -->
```sh
curl -sS "https://api.github.com/repos/{{owner}}/{{repo}}/issues?state={{state}}&per_page={{limit}}" \
  | jq -r '.[] | "#\(.number)\t\(.title)"'
```
<!-- /cmd -->

<!-- cmd:github-search-repos -->
<!-- param:language javascript|typescript|python|go|rust|<custom> -->
<!-- param:topic cli|markdown|terminal|ai|<custom> -->
<!-- param:limit 3|5|10|25|<custom> -->
```sh
curl -sS "https://api.github.com/search/repositories?q=language:{{language}}+topic:{{topic}}&sort=stars&order=desc&per_page={{limit}}" \
  | jq -r '.items[] | "\(.full_name)\t⭐ \(.stargazers_count)"'
```
<!-- /cmd -->

<!-- cmd:echo-json-post -->
<!-- param:role admin|developer|analyst|<custom> -->
```sh
curl -sS -X POST "https://httpbin.org/post" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "{{name}}",
    "email": "{{email}}",
    "role": "{{role}}"
  }' \
  | jq '.json'
```
<!-- /cmd -->
