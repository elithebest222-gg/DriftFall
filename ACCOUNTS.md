# Accounts

Players can make an account with a name and a password. It keeps coins, level, items, Arena points, challenges and the look of the character.

| | Straight away | After the setup below |
|---|---|---|
| Where the progress is | in the player's browser | online |
| On another computer | with a save code (Account, **Save code**) | log in with the same name and password |
| After clearing the browser data | gone, unless there is a save code | still there |

GitHub Pages only hands out files and cannot store anything for players. For accounts that work everywhere, the game uses [Firebase](https://firebase.google.com), a service by Google. The free plan (Spark) needs no credit card. Creating accounts and logging in is done by Google's official Firebase SDK, which comes with the game (`vendor/firebase`) and is only loaded when somebody uses an account. When its daily limit is reached, saving pauses until the next day and nothing is charged; the game goes on and keeps everything in the browser until then.

## Setup, about ten minutes, once

You need a Google account. Names of buttons in the Firebase console change from time to time; look for the closest match.

1. **Project.** Open [console.firebase.google.com](https://console.firebase.google.com) and create a project. Any name is fine. Google Analytics is not needed for accounts.
2. **Logging in.** In the menu on the left, open **Security > Authentication**, press **Get started**, choose the tab **Sign-in method**, then **Email/Password**. Switch on the first switch only and press **Save**.
3. **Place for the progress.** Open **Databases & Storage > Firestore** and press **Create database**. Choose the Standard edition, leave the database ID as `(default)`, pick a location near your players, and start in **production mode**.
4. **Who may read what.** In Firestore, open the tab **Rules**. Delete what is there, paste everything from [`firestore.rules`](firestore.rules) and press **Publish**. These rules make sure that players can only reach their own progress, and that everybody can read the leaderboard of the tournaments.
5. **Your page.** Go to the overview of the project and press the web icon `</>`. Give it any nickname and press **Register app**. The page now shows a block that starts with `const firebaseConfig = {`.
6. **Tell the game.** Open [`login.json`](login.json) here on GitHub, press the pencil and enter the two values between the quotes. Then press **Commit changes**.

```json
{
  "apiKey": "AIzaSy...",
  "projectId": "your-project-1a2b3"
}
```

You can also replace the whole file with the block from the Firebase page, `<script>` lines included; the game finds the values in it. If there is a `measurementId` in it, [visits are counted](#counting-visits). After a minute or two, reload the game. The account window then says that progress is saved online.

**The `apiKey` is not a password.** It only tells Google which project is meant, and Google says it may be in public code: [about Firebase API keys](https://firebase.google.com/docs/projects/api-keys). GitHub may still send you an alert about it. What protects the players are their passwords and the rules of step 4. Never put a *service account* or *private key* file from Firebase into this repository.

## If something does not work

The account window says what is missing:

| Message | What to do |
|---|---|
| Email/Password is not switched on / Authentication has not been started | Step 2 |
| The Firestore database has not been created | Step 3, then step 4. Check that the name of the project at the top of the console belongs to the `projectId` in `login.json`, and that you are under **Firestore**: *Realtime Database* is a different product, and the game does not use it |
| The rules from firestore.rules are not published | Step 4 |
| The apiKey or projectId in login.json is not right | Steps 5 and 6 |

Until steps 3 and 4 are done, people can already create an account and log in, but their progress stays on their computer. It goes online by itself as soon as the database is there.

## Counting visits

With a `measurementId` in `login.json` the game starts **Firebase Analytics** a few seconds after the menu appears. In the Firebase console, under Analytics, you see how many people play, from which country and with which browser. The game sends no names, no progress and nothing for advertising.

- To switch it off for everybody, delete the line `measurementId`.
- Every player can switch it off for themselves: Settings, Account, **Count my visits**. Browsers that ask not to be tracked (Global Privacy Control) are not counted.
- Google sets a cookie for this. In some countries, for example in Europe and for children in the United States, you have to tell visitors or ask them first. If you are not sure, leave it off.

## Friends

Players with an online account add each other by account name (**Party**, then **Friends**). Requests and the list are kept in Firestore, so they arrive while the other player is away and follow the account to other devices. Seeing who is online, **Join** and **Invite** go directly between the two browsers, so both have to have the game open.

**If you set up accounts before this was added, publish the rules again** (step 4 of the setup). Until then the Friends tab says that the rules are not published. A player can be found once they have logged in with a version that has friends.

## Admins

An admin account owns every skin and item, champions included, also those that a later version adds. It gets an **Admin** button in the menu (the gear at the top right) and in the pause menu of a match:

- more coins and levels
- powers in matches against bots: nothing can hurt you, every weapon with endless ammo and materials, frozen bots, a storm that waits

The powers do not exist in Arena, in tournaments or in matches with other people, and a match with a power gives no XP, coins or quests. An admin cannot see or change other players' accounts.

The list `ADMINS` in `src/admin.js` says who is one. It holds fingerprints instead of names, because this file is public. (Somebody who already guesses a name can check it against the list, but being an admin still takes that account's password.) To add somebody, put their fingerprint into the list:

```bash
printf 'driftfall-admin:%s' 'the_name_in_small_letters' | sha256sum
```

Only accounts that are saved online count. If an admin deletes their account, take them off the list, because then somebody else can sign up with that name.

## Good to know

- **Forgotten passwords cannot be reset.** The game never asks for an e-mail address, so that children can play without giving one. The way back is a save code. You can delete an account in the Firebase console, but you cannot see or restore a password.
- Accounts that were made in a browser before the setup get a button **Save it online**.
- Playing without a connection, or on two computers at once, is fine. Both parts are added up, and nothing is counted twice.
- Players can delete their account and everything in it: Account, **Delete account**.
- The same setup keeps the **leaderboard of the tournaments** online: the name, the character and today's points of players who are logged in. Everybody who opens the page can read it. Players can switch that off under Settings, Account. If you set up accounts before version 3.7, do step 4 once more with the new rules; until then only the list between the browsers works.
- What is stored: the name, the progress, and the password in a form that only Google's login service can check. Settings and keys stay in the browser. If you run a page for other people, tell them that; in some countries you have to.
- Matches run in the players' browsers, so somebody who knows how can change their own progress. They cannot reach anybody else's. With [your own game server](README.md#put-the-server-on-the-internet) the server decides about coins and levels; it keeps its own progress for each browser, separate from these accounts.
