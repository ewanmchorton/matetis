#!/bin/sh
# Сервер сам ставит новую версию приложения. Запускается таймером matetis-update.timer раз в 5 минут.
# GitHub кладёт образ в ghcr.io только после успешной сборки, поэтому сломанная сборка сюда не попадёт.
# Приложение перезапускается, только если образ действительно новый.
set -eu

cd /opt/matetis
git pull -q --ff-only || echo "Файлы сервера из GitHub не обновились, приложение обновляем всё равно"

cd deploy
# Слушатель бота не входит в образ приложения: поднимаем его при каждом проходе.
docker compose up -d telegram
before=$(docker image inspect ghcr.io/ewanmchorton/matetis:latest --format '{{.Id}}' 2>/dev/null || true)
docker compose pull -q app
after=$(docker image inspect ghcr.io/ewanmchorton/matetis:latest --format '{{.Id}}')
if [ "$before" != "$after" ]; then
  docker compose up -d app
  docker image prune -f >/dev/null
  echo "Новая версия приложения установлена: $(docker image inspect ghcr.io/ewanmchorton/matetis:latest --format '{{.Created}}')"
fi
