# Movie Reviews API

REST API למאגר סרטים וביקורות: Node.js, Express 5, TypeScript, MongoDB (Mongoose), JWT, Swagger, Vitest.

## הרצה

```bash
npm install
cp .env.example .env          # ולעדכן JWT_SECRET
docker compose up -d          # MongoDB מקומי (או MONGO_URI של Atlas ב-.env)
npm run seed                  # אופציונלי: admin@example.com / user@example.com, סיסמה password123
npm run dev
```

- API: http://localhost:3000/api
- Swagger: http://localhost:3000/api-docs

## סקריפטים

| פקודה                      | מה עושה                                 |
| -------------------------- | --------------------------------------- |
| `npm run dev`              | שרת פיתוח עם טעינה מחדש                 |
| `npm run build` / `start`  | קומפילציה ל-`dist` והרצה                |
| `npm test`                 | כל הבדיקות (MongoDB בזיכרון, בלי התקנה) |
| `npm run test:unit`        | בדיקות Unit בלבד                        |
| `npm run test:integration` | בדיקות Integration בלבד                 |
| `npm run test:api`         | בדיקות API בלבד                         |
| `npm run test:coverage`    | דוח כיסוי                               |
| `npm run typecheck`        | בדיקת טיפוסים                           |

## מבנה

```
src/
  config/            env (עם ולידציה), חיבור DB
  core/              תשתית גנרית - לא יודעת כלום על סרטים
    crud/            BaseRepository, BaseService, CrudController, createCrudRouter, crudDocs
    query/           parseListQuery: סינון, חיפוש, מיון ודפדוף לפי הגדרה
    middlewares/     authenticate, authorize, access(policy), validate, errorHandler
    auth/            JWT, תפקידים
    docs/            OpenAPI registry (Swagger נבנה מסכמות ה-zod)
    errors/          AppError
  modules/           משאבים: model, schemas (zod), service, routes
    auth/ users/ movies/ reviews/
  container.ts       יצירת repositories/services וחיבור התלויות
  routes.ts          חיבור כל המודולים ל-/api
  app.ts             בניית ה-Express app (בלי listen, בשביל הבדיקות)
  server.ts          חיבור DB + listen
tests/
  unit/ integration/ api/   setup/ helpers/
```

## השכבה הגנרית

כל משאב מקבל חמישה endpoints מקריאה אחת ל-`mountCrud`, כולל ולידציה, הרשאות ותיעוד Swagger:

```ts
mountCrud(api, '/movies', {
  service, // BaseService או מחלקה שיורשת ממנו
  schemas: { create, update, entity }, // zod: ולידציה + Swagger
  list: {
    filterable: { genres: 'string', releaseYear: 'number' }, // ?genres=Drama&releaseYear=1999
    searchable: ['title', 'description'], // ?search=matrix
    sortable: ['title', 'releaseYear', 'avgRating'], // ?sort=-avgRating,title
  },
  actions: ['list', 'get', 'create', 'update', 'remove'], // ברירת מחדל: הכל
  access: { remove: ['admin'] }, // 'public' | 'authenticated' | 'owner' | Role[]
  parent: { param: 'movieId', field: 'movie', name: 'Movie', exists }, // משאב מקונן
  docs: { tag: 'Movies', resourceName: 'movie' },
});
```

| פעולה  | נתיב          | הרשאת ברירת מחדל |
| ------ | ------------- | ---------------- |
| list   | `GET /`       | public           |
| get    | `GET /:id`    | public           |
| create | `POST /`      | authenticated    |
| update | `PATCH /:id`  | owner (או admin) |
| remove | `DELETE /:id` | owner (או admin) |

**הוספת משאב חדש:** model + סכמות zod + `new BaseService(repo, { resourceName, ownerField })` + `mountCrud`.
**לוגיקה ייחודית:** יורשים מ-`BaseService` ודורסים מתודה, עם קריאה ל-`super` (ראו `MovieService`, `ReviewService`).

פורמט תשובות: `{ data }` לפריט, `{ data: [...], meta: { total, page, limit, totalPages } }` לרשימה, `{ error: { message, details? } }` לשגיאה.

## החלטות תכנון (הפרטים שהמטלה השאירה פתוחים)

- **קריאה פתוחה לכולם**, יצירה דורשת התחברות, עריכה ומחיקה רק למי שיצר את המשאב או ל-admin.
- **`createdBy` נשמר על הסרט** ו-**`user` על הביקורת**, ונקבעים מהטוקן ולא מגוף הבקשה.
- **ביקורת אחת למשתמש לכל סרט** (בדיקה בשירות + אינדקס ייחודי ב-DB). כפילות מחזירה 409.
- **`avgRating` ו-`reviewsCount` נשמרים על הסרט** ומחושבים מחדש בכל הוספה, עריכה או מחיקה של ביקורת. ככה הצגה ומיון לפי דירוג מהירים.
- **מחיקת סרט מוחקת את הביקורות שלו.**
- **דירוג: מספר שלם 1–10.** הטקסט אופציונלי.
- **הרשמה תמיד יוצרת `user`.** רק admin יכול לשנות תפקיד (`PATCH /api/users/:id`). ה-admin הראשון נוצר ב-`npm run seed`.

## Endpoints

```
POST   /api/auth/register      POST /api/auth/login      GET /api/auth/me
GET    /api/movies             POST /api/movies
GET    /api/movies/:id         PATCH /api/movies/:id     DELETE /api/movies/:id
GET    /api/movies/:movieId/reviews                      POST /api/movies/:movieId/reviews
GET    /api/reviews            GET /api/reviews/:id      PATCH /api/reviews/:id   DELETE /api/reviews/:id
GET    /api/users  (admin)     GET /api/users/:id        PATCH /api/users/:id     DELETE /api/users/:id
```
