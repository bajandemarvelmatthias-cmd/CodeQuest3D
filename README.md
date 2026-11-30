# CodeQuest 3D

## Run it

1. Open a terminal in this folder.
2. Run `python -m http.server 8000`
3. Open `http://localhost:8000` (needs internet the first time).

## Logins

- **Admin:** username `admin`, password `admin1234` (change it right away).
- **Player:** click "Create a new account" and register any name and password.

## Play

WASD move, mouse look, E talk, Esc pause. Press 1 to 4 to answer. Talk to Elder Print first.

## Languages

Stage 1 questions use Java, Stage 2 bug fixing uses Python, and the Lord Glitch fight uses JavaScript. Every code box starts with a comment naming its language.

## Admin

The admin does not play. Logging in as `admin` opens the dashboard instead of the game.

1. **Password** tab: change the admin password (do this first).
2. **Questions** tab: pick a question, edit the text, code, answers, and the explanation shown for a wrong answer, tick the correct answer, then click **Save**. **Restore original** undoes it.
3. **Log out** to leave.

Everything is saved in this browser only. Forgot the admin password? Delete the `codequest3d.accounts` key in the browser dev tools (this also removes player accounts).
