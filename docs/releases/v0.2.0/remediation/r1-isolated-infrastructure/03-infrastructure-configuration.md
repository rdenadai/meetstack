# Infrastructure configuration

The configuration is `infra/docker-compose.validation.yml` layered over the existing base and `infra/.env.validation`. It reuses the project images and healthchecks while overriding names, ports, volumes, network, credentials, bucket, CORS, and tunnel mode. No production deployment or destructive Docker cleanup was used.
