# GM communication and season backups

The GM header has Email and Texts buttons with unread counts. The first event sends a camp receipt on the new season's Monday and a player text on Tuesday. When the GM skips over Tuesday, the player text is available after the match and is still dated Tuesday. Email starts as the place for formal notes; texts carry player dialogue and response choices. The addresses end in .invalid and are fictional. Nothing is sent outside the game.

Reading and replying are separate. A reply is recorded once, changes the sender's trust and morale, and survives reload. The player's offseason preferences affect whether support or a firmer response lands better. The phone does not replay decisions automatically or block simulating a season. This first slice does not generate arbitrary subjects, attachments, or external notifications. Later event types can use the same channel and response model for injuries, selection, contracts and board requests.

During a full browser season test the active save succeeded, but the previous-season backup could not update when both uncompressed snapshots approached the browser's local-storage limit. Large snapshots are now compressed losslessly in browser storage; imports and manual exports remain JSON. Continue and Load Backup read both older plain JSON and compressed internal saves. If browser storage is unavailable or actually full, the existing save warnings still appear. The quota test writes two saves under an artificial limit and confirms the first remains accessible as the backup.

The handset has a dock for Email, Texts and Contacts. The contact list is built from the current playing squad and staff, not mock entries. Contacts without a club conversation show an empty thread. Texts are grouped by player ID, with received messages on the left and replies on the right. Archived texts and past replies stay readable when a player leaves during the retained camp history; the game does not apply current-roster effects to an archived conversation. A new reply schedules one follow-up for the next simulated club day, including when Quick Sim skips over it. Only scheduled follow-ups show the waiting bubble. Reload and changes of screen do not advance the clock, and existing saved replies without a scheduled follow-up continue to show as sent.

## Phone apps (December 2026)

Status: implemented locally and covered by `test/gm-phone-apps.test.mjs` and `test/browser/gm_phone_apps.py`. Not yet verified in a release candidate or live. Screenshots: [docs/screenshots/gm-phone-apps](screenshots/gm-phone-apps/).

The handset now behaves like a set of real apps. The Email and Texts buttons in the header still open those apps directly.

- **Home screen:** the bar at the bottom of the phone opens it. It shows the day, season and club, a summary of unread mail and replies needed, and Email, Texts, Contacts and News icons with red unread badges. A message that is both unread and waiting for a reply counts once.
- **Email:**
  - The inbox lists the sender, a timestamp from the game calendar (for example "Wk 1 · Mon"), the subject in bold while unread, a two-line preview and a blue unread dot.
  - An open email shows the sender's initials, their name and organisation, "to you" and the date. Plain emails read as a letter: a greeting, the message and a sign-off. Trade emails show the dated trade conversation from [GM_TRADE_INBOX.md](GM_TRADE_INBOX.md), dated by its latest event.
- **Texts:**
  - Conversations show the player's portrait, the last message (or "You: …" after a reply), a timestamp and unread and reply-needed markers.
  - The thread has a centred contact header with an info button, grey incoming bubbles and blue outgoing ones.
  - After your reply the receipt reads "Delivered". It changes to "Read" once their answer arrives. While the answer is still due, animated typing dots show.
  - Opening a thread with a new message shows the sender typing for about a second before the bubble appears. This is skipped under reduced motion. Reply choices sit in a compose tray at the bottom.
- **Contacts:** the squad and staff are listed alphabetically under letter headings, with search. Each contact opens a card: portrait or initials, role and club, a Message button, and public details only (position, age and contract for players). Private medical or interest data is never shown.

No real-world clock time is invented: timestamps come from the club calendar. Nothing about message content, replies, trust or morale has changed. This is a presentation change over the same saved data.

## Phone button, notifications and reply tone (December 2026)

Status: implemented locally and covered by `test/browser/gm_phone_apps.py` and `test/browser/gm_trade_inbox.py`. Not yet verified in a release candidate or live. Screenshots: [docs/screenshots/gm-phone-launcher](screenshots/gm-phone-launcher/).

- **Phone button:** the club header has a handset button labelled *Phone* that opens the phone's home screen. A red badge shows how many items are unread or need a reply. While anything is waiting, the handset turns red and gives a short buzz every few seconds. The buzz is skipped under reduced motion. The Email and Texts shortcuts beside it still open those apps directly.
- **Notifications:** when a new email or text arrives during play (for example a player's answer after the next simulated day), a banner slides in at the top right of the screen. It shows the sender and a preview of the newest message. Selecting the banner opens that email or text thread. It closes after eight seconds or with its close button. Messages already waiting when a career loads do not pop up; the badge covers them. No banner is shown while the phone is already open.
- **Text tone:** player texts and the replies you can send are written informally, as short messages with the odd emoji.
- **Email tone:** trade correspondence is laid out as an email chain. Each message has a sender, a *To:* line, a date, a greeting, a body and a sign-off: *Regards, General Manager, {club}* from you, the rival GM's name and club from them, and the League Office for outcomes. Confirming a swap adds your confirmation email before the League Office's registration notice. Each reply button shows the email it will send (*Sends: "…"*). The Trade Centre keeps the compact record view of the same conversation.

The wording changes are presentation only: the saved reply choices, trust and morale effects, and trade rules are unchanged.

