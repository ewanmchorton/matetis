## Communication
- Communicate with the user in Russian.
- Explain technical decisions in plain language.
- Assume the user is not a professional developer.
- Do not hide important architectural decisions behind jargon.
- Before making significant architectural changes, explain the reason and consequences.

## Как объяснять и предлагать шаги

Человек впервые разрабатывает приложение. Эти правила действуют в каждом чате.

- Объясняй шаг простым языком и называй конкретный результат: какой файл, таблица или настройка появится и что после этого можно проверить.
- Не используй расплывчатые формулировки вроде «подключить экран». Пиши, что именно создаётся или меняется и зачем.
- Название приложения пишется **МАТЭТИС** – через «Э» (решение от 16 октября 2026). Не переспрашивай.
- В текстах для людей тире только среднее «–», длинное «—» не используй (раздел «Тексты» в [`docs/design-guide.md`](docs/design-guide.md)).
- Просьбу поменять формулировку выполняй сразу во всех местах, где она видна человеку: экраны, кнопки, подписи, документы. Старый вариант не оставляй. Сразу коммить эту правку и отправляй на GitHub, не дожидаясь отдельной просьбы. В коммит только она: чужие незакоммиченные файлы не включай.
- Задачи для копирайтера записывай в [`docs/copywriter-brief.md`](docs/copywriter-brief.md) отдельным разделом.
- Размеры, цвета и отступы интерфейса бери из [`docs/design-guide.md`](docs/design-guide.md), а не с картинок в `design/screens/`.
- В `design/screens/` и `design/backgrounds/` лежат только актуальные макеты и фоны. Когда кладёшь новую версию, старую удаляй (она останется в истории Git) и обновляй `design/backgrounds/README.md`.
- Если в новом макете тексты отличаются от текстов в приложении, сам их не меняй. Перечисли расхождения и предложи, какие оставить. Меняй после ответа.
- Значки не рисуй и не заменяй «похожими». Бери их с картинки, которую человек положил в папку. Если на картинке значка нет, спроси.
- Финальный дизайн ещё готовится. В первую очередь делай техническую основу, которую не придётся переделывать после макетов. Экраны прототипа не перестраивай под будущий дизайн заранее.
- Перед предложением следующего шага проверь зависимости. Например, карточка человека в базе нужна до того, как регистрация в приложении начнёт сохранять имя и согласие.
- Предлагай только ближайший шаг. Не расписывай большую последовательность задач.
- Если для шага нужно действие во внешнем сервисе (хостинг, GitHub, сервис рассылок и другие), давай пошаговую инструкцию: какой сайт открыть, где зарегистрироваться, куда нажать, что скопировать и куда вставить. Одно действие – один пункт. Пароли и секретные ключи вводит сам человек, не агент. После каждого шага скажи, как проверить, что всё получилось.

# Project rules
- Before significant changes, inspect the existing code and briefly describe the plan.
- Prefer simple, maintainable solutions. Do not overengineer.
- Follow Feature-Sliced Design where it improves code organization.
- Apply Clean Architecture principles pragmatically, without unnecessary abstraction.
- Keep UI, business logic, data access, and infrastructure concerns separated.
- For PostgreSQL database design, use 3NF by default unless there is a clear reason not to.
- Do not introduce new libraries, services, or architectural layers without explaining why they are needed.
- Do not refactor unrelated code unless explicitly requested.
- Keep changes scoped to the current task.
- After meaningful changes, run relevant typecheck, lint, tests, and build.
- Do not hide errors with `any`, `@ts-ignore`, disabled lint rules, or similar workarounds unless clearly justified.
- Never silently change or delete database schema, migrations, or data.
- If an important architectural decision is unclear, present the options instead of guessing.

## Проверка результатов и достоверность отчётов

Перед сообщением о завершении любой задачи агент обязан проверить её фактический результат с помощью инструментов, а не на основании предположений.

1. **Файлы:** после создания, изменения или удаления проверить фактическое состояние файлов.
2. **Git:** всегда различать локальные изменения, коммиты, рабочую ветку, удалённую ветку, pull request и `main`. Не утверждать, что изменения находятся в `main`, если они ещё не объединены.
3. **Публикация:** успешная локальная сборка не означает успешный деплой. Если задача включает публикацию, проверить статус деплоя и результат на опубликованном сайте.
4. **Функциональность:** успешная сборка не означает, что функция работает. Проверить соответствующий пользовательский сценарий.
5. **Отчёт:** сообщать только подтверждённые результаты. Чётко разделять «сделано», «проверено» и «не проверено».
6. **Ошибки:** если проверить результат невозможно, прямо указать это. Не заменять проверку уверенными формулировками.

Перед завершением задач использовать навык Superpowers `verification-before-completion`, когда он применим.

Не требовать от пользователя ручной перепроверки того, что агент способен проверить самостоятельно.

Правило распространяется на все будущие задачи проекта МАТЭТИС.

### Работа с Git

Проект разрабатывает один человек с помощью AI-агентов.

По умолчанию выполняй изменения непосредственно в текущей рабочей ветке `main`, создавай коммит и отправляй его на GitHub после успешных проверок.

Не создавай отдельные ветки, worktrees и Pull Requests для обычных задач, если я явно об этом не попросил.

Для крупных или рискованных изменений сначала предложи работу в отдельной ветке.

Правила Git-процесса проекта имеют приоритет над стандартным workflow навыков Superpowers, если это не противоречит системным ограничениям среды.

Два чата могут идти сразу, но код приложения в один момент меняет и отправляет на GitHub только один. Второй чат в это время отвечает на вопросы и не сохраняет файлы. Перед сохранением подтяни свежий `main`. Если за это время другой чат менял те же файлы, не затирай его правки: прочитай их заново. Не отправляй на GitHub, пока проверка типов не прошла. Всё, что отправлено в `main`, попадает на сайт само: сервер раз в 5 минут ставит новую успешную сборку. Поэтому отправка в `main` – это сразу публикация для тестовой группы. Не говори, что правка уже на сайте, пока сборка образа на GitHub не стала зелёной и сервер её не поставил (`journalctl -u matetis-update`): одна ошибка сборки оставляет на сайте всю предыдущую версию, включая чужие готовые правки.

## Архитектура приложения

Принятое решение записано в [`docs/architecture.md`](docs/architecture.md). Перед изменениями входа, базы, файлов и публикации читай его и не предлагай другой хостинг, базу или хранилище без явной просьбы.

Кратко: один сервер в России, на нём через Docker Compose работают приложение Next.js с серверной частью и база PostgreSQL. Вход – Better Auth, работа с базой – Drizzle. Книги, картинки и аудио – на диске того же сервера, видео – на YouTube. Каждую ночь копия базы уходит в S3-хранилище. Сейчас всё запускается локально, сервер арендуется перед тестовой группой.

Чат про архитектуру не пишет код приложения. Он фиксирует решение и одно следующее задание. Реализацию этого задания веди в отдельном чате.

Порядок этапов и текущий этап записаны в [`docs/plan.md`](docs/plan.md). Делай только текущий этап и не начинай следующий, пока текущий не проверен.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
