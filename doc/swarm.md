# Docker Swarm

Use a Swarm manager and a registry reachable from every node. Build images
for the target nodes' CPU architecture. Use a new version tag for each release.

```sh
export API_IMAGE=registry.example.org/team/pulse-api:0.1.0
export WEB_IMAGE=registry.example.org/team/pulse-web:0.1.0
export PORT=8080
docker compose build api web
docker compose push api web
```

Replace the registry and image names before running the commands. If the
builder lacks a required CA, run `./scripts/build-local.sh` instead of
`docker compose build api web`. The script reads both exported image names.

On the manager, export the same three variables. Swarm does not load Compose's
local `.env`. Select **one** database node and create the secret once.

```sh
docker node ls
docker node update --label-add pulse_db=true YOUR_DATABASE_NODE
openssl rand -hex 32 | docker secret create pulse_password -
```

Validate and deploy from the repository root.

```sh
docker stack config -c stack.yml
docker stack deploy --with-registry-auth -c stack.yml pulse
docker stack services pulse
docker service logs pulse_api
```

Open the published port on a Swarm node. The routing mesh exposes it across
the swarm. Restrict ingress to the intended audience. For internet access,
provide TLS and access controls at your reverse proxy and disable SSE buffering.

The database uses a node-local volume. Keep its label on the same node.
The API migrates the database on startup. Swarm retries the API if PostgreSQL
is still starting. The API and web services can be replicated: the traffic
limit lives in PostgreSQL and the advisory lock prevents duplicate batches.

Run `docker stack rm pulse` to remove the services. The secret and database
volume persist. Reuse the same secret with the existing database.
