#!/bin/sh
# Use host registries for environments with a custom CA on the host.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/settings" "$work/web"
(cd back && cargo vendor --locked "$work/vendor") > "$work/settings/config.toml"
sed -i.bak "s|^directory = .*|directory = \"/tmp/vendor\"|" "$work/settings/config.toml"
sed '/^RUN cargo build/i\
COPY --from=vendor / /tmp/vendor/\
COPY --from=settings /config.toml .cargo/config.toml
' back/Dockerfile | docker build --build-context vendor="$work/vendor" --build-context settings="$work/settings" -f - -t "${API_IMAGE:-pulse-api:local}" back
(cd front && npm ci && npm run build)
cp -R front/dist front/nginx.conf "$work/web/"
sed -n '/^ARG NGINX_IMAGE=/,$p' front/Dockerfile | sed 's|--from=build /app/dist|dist|' | docker build -f - -t "${WEB_IMAGE:-pulse-web:local}" "$work/web"
