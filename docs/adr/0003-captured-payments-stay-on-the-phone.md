# Captured payments stay on the phone until they are filed

Neither Google Wallet nor Apple Pay lets an app read payments, so the phone app captures them itself (Google Wallet's payment notification on Android, a Shortcuts "Transaction" automation on iPhone). A captured payment, the To review list and the "last choice at this merchant" memory live only on the phone that captured them. The API sees a payment only when its owner files it as a shared or personal expense, through the normal create-expense path. Reading someone's card payments is sensitive: keeping unfiled ones on the device means a payment dismissed as "not a trip expense" never reached us, and the Play disclosure can say "sends nothing until you file one".

## Considered Options

- **Send captured payments to the server right away**: To review would show on the web and on a second phone, but every coffee bought during a trip would sit in our database, including the ones the person throws away.
- **Keep them on the phone** (chosen): web and other phones never see unfiled payments, and suggestions don't follow you to a new phone.

## Consequences

The demo seed can't fill To review, so CI screenshots use a "Simulate a payment" action that exists only in development builds. Moving To review to the server later needs a new table, a migration of what's on phones, and a new privacy disclosure.
