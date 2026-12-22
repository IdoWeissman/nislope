import type { Translation } from '../translation';

/** A trip's own expense categories: the Categories dialog / screen and the New category form. */
const en = {
  title: 'Categories',
  intro: 'Everyone on the trip can use these. Only editors can change them.',
  own: 'This trip’s categories',
  none: 'None yet. Add one for spending the usual five don’t cover, like laundry or souvenirs.',
  usual: 'On every trip',
  add: 'New category',
  addOption: 'New category…',
  editTitle: 'Edit category',
  edit: (name: string) => `Edit category ${name}`,
  delete: (name: string) => `Delete category ${name}`,
  unused: 'Not used yet',
  /** `personal`: how many of the `count` expenses are the viewer's own personal ones. */
  used: (count: number, personal: number) => {
    const expenses = `${count} ${count === 1 ? 'expense' : 'expenses'}`;
    if (personal === 0) return expenses;
    return personal === count ? `${expenses}, only yours` : `${expenses}, ${personal} only yours`;
  },
  showUsed: 'Show in the list',
  name: 'Name',
  namePlaceholder: 'e.g. Souvenirs',
  everyoneSees: 'Everyone on the trip sees this name.',
  renames: 'A new name also changes on every expense in this category.',
  color: 'Colour',
  icon: 'Icon',
  saveNew: 'Add category',
  added: (name: string) => `${name} added.`,
  updated: 'Category updated.',
  /** `count`: how many expenses moved `to` another category, as far as the viewer can see. */
  deleted: (name: string, count: number, to: string) =>
    count === 0
      ? `${name} deleted.`
      : `${name} deleted. ${count} ${count === 1 ? 'expense' : 'expenses'} moved to ${to}.`,
  deleteTitle: (name: string) => `Delete “${name}”?`,
  /**
   * `count`: the expenses the viewer can see, `personal` of them only theirs; other people's
   * personal ones are only mentioned.
   */
  deleteBody: (count: number, personal: number, to: string) =>
    count === 0
      ? 'No expenses you can see use it. This can’t be undone.'
      : `${personal === count ? 'Your ' : ''}${count} ${count === 1 ? 'expense moves' : 'expenses move'} to ${to}${personal === count ? '' : ', for everyone on the trip'}. This can’t be undone.`,
  deletePersonal: (to: string) => `Personal expenses other people keep in it move to ${to} too.`,
  moveTo: 'Move its expenses to',
  deleteConfirm: 'Delete',
  nameEmpty: 'Give the category a name.',
  takenUsual: (name: string) => `“${name}” is already on every trip.`,
  takenOwn: (name: string) => `This trip already has “${name}”.`,
  looksLike: (name: string) => `Looks the same as ${name}.`,
  loadFailed: "We couldn't load the categories.",
  colors: {
    ORANGE: 'Orange',
    PINK: 'Pink',
    PLUM: 'Plum',
    INDIGO: 'Indigo',
    CYAN: 'Blue-green',
    OLIVE: 'Olive',
    BROWN: 'Brown',
    SLATE: 'Grey',
  },
  icons: {
    FOOD: 'Fork and knife',
    COFFEE: 'Coffee cup',
    DRINKS: 'Cocktail glass',
    GROCERIES: 'Shopping cart',
    SHOPPING: 'Shopping bag',
    GIFT: 'Gift',
    BED: 'Bed',
    CAR: 'Car',
    BUS: 'Bus',
    TRAIN: 'Train',
    PLANE: 'Plane',
    BOAT: 'Sailing boat',
    FUEL: 'Fuel pump',
    TICKET: 'Ticket',
    MUSEUM: 'Museum',
    MUSIC: 'Music',
    CAMERA: 'Camera',
    BEACH: 'Beach umbrella',
    MOUNTAIN: 'Mountain',
    HEALTH: 'Medical cross',
    LAUNDRY: 'Washing machine',
    PHONE: 'Phone',
    TAG: 'Tag',
  },
};

const he: Translation<typeof en> = {
  title: 'קטגוריות',
  intro: 'כולם בטיול יכולים להשתמש בהן. רק עורכים יכולים לשנות אותן.',
  own: 'הקטגוריות של הטיול',
  none: 'עדיין אין. אפשר להוסיף קטגוריה להוצאות שחמש הרגילות לא מכסות, כמו כביסה או מזכרות.',
  usual: 'בכל טיול',
  add: 'קטגוריה חדשה',
  addOption: 'קטגוריה חדשה…',
  editTitle: 'עריכת קטגוריה',
  edit: (name: string) => `עריכת הקטגוריה ${name}`,
  delete: (name: string) => `מחיקת הקטגוריה ${name}`,
  unused: 'עדיין לא בשימוש',
  used: (count: number, personal: number) => {
    const expenses = count === 1 ? 'הוצאה אחת' : `${count} הוצאות`;
    if (personal === 0) return expenses;
    return personal === count ? `${expenses}, רק שלי` : `${expenses}, ${personal} מהן רק שלי`;
  },
  showUsed: 'הצגה ברשימה',
  name: 'שם',
  namePlaceholder: 'למשל מזכרות',
  everyoneSees: 'כולם בטיול רואים את השם הזה.',
  renames: 'שם חדש ישתנה גם בכל ההוצאות שבקטגוריה.',
  color: 'צבע',
  icon: 'סמל',
  saveNew: 'הוספת קטגוריה',
  added: (name: string) => `הקטגוריה ${name} נוספה.`,
  updated: 'הקטגוריה עודכנה.',
  deleted: (name: string, count: number, to: string) =>
    count === 0
      ? `הקטגוריה ${name} נמחקה.`
      : `הקטגוריה ${name} נמחקה. ${count === 1 ? 'הוצאה אחת עברה' : `${count} הוצאות עברו`} אל „${to}”.`,
  deleteTitle: (name: string) => `למחוק את „${name}”?`,
  deleteBody: (count: number, personal: number, to: string) =>
    count === 0
      ? 'אין הוצאות גלויות לך בקטגוריה. אי אפשר לבטל את המחיקה.'
      : `${count === 1 ? 'הוצאה אחת' : `${count} הוצאות`}${personal === count ? ' (רק שלי)' : ''} ${count === 1 ? 'תעבור' : 'יעברו'} אל „${to}”${personal === count ? '' : ', אצל כולם בטיול'}. אי אפשר לבטל את המחיקה.`,
  deletePersonal: (to: string) => `גם הוצאות אישיות של אחרים בקטגוריה יעברו אל „${to}”.`,
  moveTo: 'לאן להעביר את ההוצאות',
  deleteConfirm: 'מחיקה',
  nameEmpty: 'צריך לתת לקטגוריה שם.',
  takenUsual: (name: string) => `„${name}” כבר קיימת בכל טיול.`,
  takenOwn: (name: string) => `כבר יש בטיול „${name}”.`,
  looksLike: (name: string) => `נראית בדיוק כמו „${name}”.`,
  loadFailed: 'לא הצלחנו לטעון את הקטגוריות.',
  colors: {
    ORANGE: 'כתום',
    PINK: 'ורוד',
    PLUM: 'סגול',
    INDIGO: 'אינדיגו',
    CYAN: 'כחול-ירוק',
    OLIVE: 'זית',
    BROWN: 'חום',
    SLATE: 'אפור',
  },
  icons: {
    FOOD: 'מזלג וסכין',
    COFFEE: 'כוס קפה',
    DRINKS: 'כוס קוקטייל',
    GROCERIES: 'עגלת קניות',
    SHOPPING: 'שקית קניות',
    GIFT: 'מתנה',
    BED: 'מיטה',
    CAR: 'מכונית',
    BUS: 'אוטובוס',
    TRAIN: 'רכבת',
    PLANE: 'מטוס',
    BOAT: 'סירת מפרש',
    FUEL: 'משאבת דלק',
    TICKET: 'כרטיס',
    MUSEUM: 'מוזיאון',
    MUSIC: 'מוזיקה',
    CAMERA: 'מצלמה',
    BEACH: 'שמשייה',
    MOUNTAIN: 'הר',
    HEALTH: 'צלב רפואי',
    LAUNDRY: 'מכונת כביסה',
    PHONE: 'טלפון',
    TAG: 'תווית',
  },
};

export default { en, he };
