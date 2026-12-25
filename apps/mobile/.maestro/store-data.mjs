// Temporary: demo data for the Google Play screenshots. node store-data.mjs <en|he> <time zone>
import { readFileSync, writeFileSync } from 'node:fs';
const [lang, zone, homeZone] = process.argv.slice(2);
const path = 'apps/api/prisma/seed.ts';
let s = readFileSync(path, 'utf8');
const swap = (a, b) => {
  if (!s.includes(a)) throw new Error(`Not in the seed: ${a}`);
  s = s.replaceAll(a, () => b);
};
swap("'Europe/Lisbon'", `'${zone}'`);
// Two hours ahead of the trip's zone, as Israel is of Lisbon, so flights still land after they leave.
swap("'Asia/Jerusalem'", `'${homeZone}'`);
swap("budget: '2500.00'", "budget: '2800.00'");
swap("[daniel, maya], [ido]]", '[daniel, maya, ido], []]');
swap("paidById: maya.id,\n      description: 'Flights", "paidById: ido.id,\n      description: 'Flights");
// Pena Palace after lunch, so the day has no clash, and votes on the first proposal.
swap("startLocal: on(2, '09:30')", "startLocal: on(2, '15:00')");
swap(
  "      { activityId: byTitle('Surf lesson in Ericeira'), userId: daniel.id },",
  "      { activityId: byTitle('Surf lesson in Ericeira'), userId: daniel.id },\n      { activityId: byTitle('Bike ride to Cascais'), userId: maya.id },\n      { activityId: byTitle('Bike ride to Cascais'), userId: noa.id },",
);
if (lang === 'en') swap("homeCurrency: 'ILS'", "homeCurrency: 'USD'");
if (lang === 'he') {
  const he = {
    Ido: 'עידו', Maya: 'מאיה', Noa: 'נועה', Daniel: 'דניאל',
    'Lisbon with the crew': 'ליסבון עם החבר׳ה', 'Lisbon, Portugal': 'ליסבון, פורטוגל',
    'Check in · Alfama apartment': 'צ׳ק־אין בדירה באלפמה',
    'Dinner at Taberna da Rua': 'ארוחת ערב בטברנה דה רואה',
    'Tram 28 + Castelo de São Jorge': 'חשמלית 28 ומבצר סאו ז׳ורז׳',
    'Coffee at the corner café': 'קפה בבית הקפה בפינה',
    'Sintra day trip': 'טיול יום לסינטרה', 'Lunch in Sintra village': 'צהריים בכפר סינטרה',
    'Presents at Ribeira market': 'מתנות בשוק ריביירה',
    'Petiscos before the show': 'פטיסקוס לפני המופע', 'Fado night': 'ערב פאדו',
    'Pastéis de Belém + Jerónimos': 'פסטייש דה בלם ומנזר ז׳רונימוש',
    'Riverside walk to the tower': 'טיילת הנהר עד המגדל',
    'Sunset sail on the Tagus': 'שיט שקיעה על הטז׳ו',
    'Surf lesson in Ericeira': 'שיעור גלישה באריסיירה',
    'LX Factory brunch + market': 'בראנץ׳ ושוק ב־LX Factory',
    'Bike ride to Cascais': 'רכיבת אופניים לקשקאיש',
    'Rua dos Remédios': 'רואה דוש רמדיוש', Alfama: 'אלפמה', Castelo: 'המבצר', Sintra: 'סינטרה',
    'Cais do Sodré': 'קאיש דו סודרה', 'Bairro Alto': 'באירו אלטו', Belém: 'בלם',
    'Doca de Alcântara': 'רציף אלקנטרה', Alcântara: 'אלקנטרה', 'Belém → Cascais': 'מבלם לקשקאיש',
    'Ask for a table outside. Cash only, so stop at the ATM by the station first.':
      'לבקש שולחן בחוץ. רק מזומן, אז עוצרים קודם בכספומט ליד התחנה.',
    'Pastries first, the queue is shorter before noon. Bring the student cards.':
      'קודם מאפים, התור קצר יותר לפני הצהריים. להביא כרטיסי סטודנט.',
    'Two-hour catamaran from Doca de Alcântara. Drinks included, leaves at 18:30.':
      'שעתיים בקטמרן מרציף אלקנטרה. כולל שתייה, יוצאים ב־18:30.',
    'Beginner group lesson, boards and wetsuits included. 50 min drive from Lisbon.':
      'שיעור קבוצתי למתחילים, כולל גלשנים וחליפות. 50 דקות נסיעה מליסבון.',
    'Sunday market, bookshops and brunch at a converted factory under the bridge.':
      'שוק של יום ראשון, חנויות ספרים ובראנץ׳ במפעל ישן מתחת לגשר.',
    'Coastal bike path from Belém, train back. Easy pace, about 3 hours.':
      'שביל אופניים לאורך החוף מבלם, וחזרה ברכבת. קצב נוח, כשלוש שעות.',
    Groceries: 'סופר', groceries: 'סופר', Souvenirs: 'מזכרות', souvenirs: 'מזכרות',
    'Apartment deposit': 'מקדמה לדירה', 'Apartment balance': 'יתרת התשלום לדירה',
    'Tram & castle tickets': 'כרטיסים לחשמלית ולמבצר', 'Wine & snacks': 'יין ונשנושים',
    'Fado night tickets': 'כרטיסים לערב פאדו', 'Car rental, 2 days': 'השכרת רכב ליומיים',
    'Sintra train': 'רכבת לסינטרה', 'Airport taxi': 'מונית משדה התעופה',
    'Museum passes': 'כרטיסים למוזיאונים', 'Pastelaria + market run': 'מאפייה וקניות בשוק',
    'Azulejo tiles for home': 'אריחי אזולז׳ו לבית', 'Pastéis de nata, solo run': 'פסטל דה נאטה לבד',
    'Fado CD': 'דיסק פאדו', 'Flights to Lisbon': 'טיסות לליסבון',
    'Tel Aviv ⇄ Lisbon': 'תל אביב ⇄ ליסבון', 'Tel Aviv': 'תל אביב', Lisbon: 'ליסבון',
    'Casa do Largo, Alfama': 'קאזה דו לארגו, אלפמה', 'Apartment · 5 nights': 'דירה · 5 לילות',
    'Rua dos Remédios 42, Lisbon': 'רואה דוש רמדיוש 42, ליסבון',
    'Self check-in. Key box code 4471.': 'צ׳ק־אין עצמאי. קוד לתיבת המפתחות: 4471.',
    'Taberna da Rua': 'טברנה דה רואה', 'Restaurant · table for 4': 'מסעדה · שולחן לארבעה',
    'Catamaran tour': 'שיט בקטמרן', 'Rossio → Sintra · 4 tickets': 'מרוסיו לסינטרה · 4 כרטיסים',
    'Car rental · Drive Example': 'השכרת רכב', 'Drive Example': 'השכרת רכב בליסבון',
    'Lisbon Oriente Station': 'תחנת אוריינטה, ליסבון', 'Pena Palace': 'ארמון פנה',
    'Timed entry · 4 adults': 'כניסה בשעה קבועה · 4 מבוגרים',
    'Casa da Saudade · 4 tickets': 'קאזה דה סאודדה · 4 כרטיסים',
  };
  for (const [a, b] of Object.entries(he)) swap(`'${a}'`, `'${b}'`);
}
writeFileSync(path, s);
