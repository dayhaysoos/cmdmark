# Example commands

These commands use files beside this Markdown file:

- `demo.db` is a tiny seeded SQLite database.
- `.env` provides fake demo values for `$API_BASE_URL` and `$API_TOKEN`.

`cmdmark` sets `$CMDMARK_DIR` and loads `.env` from the command file directory
when it runs a command, so these work from the repo root or from inside
`examples/`.

## SQLite

<!-- cmd:sqlite-list-users -->
```sh
sqlite3 -header -column "$CMDMARK_DIR/demo.db" \
  "SELECT id, name, email, role, status FROM users ORDER BY id;"
```
<!-- /cmd -->

<!-- cmd:sqlite-list-query-values -->
```sh
sqlite3 -header -column "$CMDMARK_DIR/demo.db" \
  "SELECT 'role' AS field, role AS value, COUNT(*) AS count FROM users GROUP BY role
   UNION ALL
   SELECT 'status' AS field, status AS value, COUNT(*) AS count FROM users GROUP BY status
   ORDER BY field, value;"
```
<!-- /cmd -->

<!-- cmd:sqlite-get-user -->
<!-- param:user_id 1|2|3|4|<custom> -->
```sh
sqlite3 -header -column "$CMDMARK_DIR/demo.db" \
  "SELECT id, name, email, role, status FROM users WHERE id = {{user_id}};"
```
<!-- /cmd -->

<!-- cmd:sqlite-find-users -->
<!-- param:role admin|developer|analyst|<custom> -->
<!-- param:status active|inactive -->
<!-- param:limit 1|5|10|25|<custom> -->
```sh
sqlite3 -header -column "$CMDMARK_DIR/demo.db" \
  "SELECT id, name, email, role, status FROM users
   WHERE role = '{{role}}' AND status = '{{status}}'
   ORDER BY id
   LIMIT {{limit}};"
```
<!-- /cmd -->

<!-- cmd:sqlite-update-user-status -->
<!-- param:user_id 1|2|3|4|<custom> -->
<!-- param:status active|inactive -->
```sh
sqlite3 "$CMDMARK_DIR/demo.db" \
  "UPDATE users SET status = '{{status}}' WHERE id = {{user_id}};
   SELECT changes() AS rows_updated;"
```
<!-- /cmd -->

## Curl

<!-- cmd:api-find-users -->
<!-- param:role admin|developer|analyst|<custom> -->
<!-- param:status active|inactive -->
<!-- param:limit 1|5|10|25|<custom> -->
```sh
response="$(curl -sS -w '\n%{http_code}' "$API_BASE_URL/get?role={{role}}&status={{status}}&limit={{limit}}" \
  -H "Authorization: Bearer $API_TOKEN")" && \
body="${response%$'\n'*}" && \
http_status="${response##*$'\n'}" && \
jq --arg status "$http_status" '{status: ($status | tonumber), url, args, authorization: .headers.Authorization}' <<< "$body"
```
<!-- /cmd -->

<!-- cmd:api-create-user -->
<!-- param:role admin|developer|analyst|<custom> -->
<!-- param:status active|inactive -->
```sh
response="$(curl -sS -w '\n%{http_code}' -X POST "$API_BASE_URL/post" \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "{{name}}",
    "email": "{{email}}",
    "role": "{{role}}",
    "status": "{{status}}"
  }')" && \
body="${response%$'\n'*}" && \
http_status="${response##*$'\n'}" && \
jq --arg status "$http_status" '{status: ($status | tonumber), json, authorization: .headers.Authorization}' <<< "$body"
```
<!-- /cmd -->
