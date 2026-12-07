# TripPack Frontend

Веб-интерфейс для планирования поездок и составления списков вещей. Лабораторная работа № 4 по дисциплине DevOps.

## Возможности

- Создание, редактирование, удаление и копирование поездок.
- Управление списками вещей.
- Фильтрация вещей по категориям и состоянию сборов.
- Отслеживание прогресса сборов.
- Настройка и сохранение адреса сервера.

## Запуск

Скачивание Docker-образа бэкенда:

```bash
docker pull ghcr.io/artempl43/trippack-backend:latest
```

Запуск контейнера:

```bash
docker run -d --name trippack -p 127.0.0.1:8000:8000 -v trippack_data:/data -e DATABASE_URL=sqlite:////data/trippack.sqlite3 ghcr.io/artempl43/trippack-backend:latest
```

Для Git Bash на Windows перед командой `docker run` необходимо добавить `MSYS_NO_PATHCONV=1`.

Откройте [веб-приложение](https://artempl43.github.io/TripPack-Frontend/) и в настройках сервера укажите адрес `http://127.0.0.1:8000`.

## Локальная разработка

Требуется Node.js версии 24 или новее.

```bash
npm ci
npm run dev
```

## Ссылки

- [Веб-приложение](https://artempl43.github.io/TripPack-Frontend/)
- [Репозиторий бэкенда](https://github.com/artempl43/TripPack-Backend)
- [Документация REST API](https://artempl43.github.io/TripPack-Backend/)