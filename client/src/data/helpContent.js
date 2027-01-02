// Complete bilingual (English + Malayalam) End-User Operations Manual for PosYard.
// Written in simple, everyday language so yard staff can use the app with zero external training.

export const HELP_SECTIONS = [
  {
    id: 'daily-routine',
    link: '/',
    icon: 'today',
    title: {
      en: '1. Daily Yard Routine (Start to End of Day)',
      ml: '1. ദിനചര്യ (രാവിലെ മുതൽ വൈകുന്നേരം വരെ)',
    },
    summary: {
      en: 'Follow these 4 simple steps every day to keep stock, bills, and cash 100% accurate.',
      ml: 'സ്റ്റോക്കും ബില്ലുകളും ക്യാഷും കൃത്യമായി സൂക്ഷിക്കാൻ ദിവസവും ഈ 4 എളുപ്പമുള്ള ഘട്ടങ്ങൾ പിന്തുടരുക.',
    },
    steps: [
      {
        en: 'Morning: Click "Cash Drawer" in the top bar and confirm the opening cash in your drawer. (It auto-shows yesterday’s closing cash.)',
        ml: 'രാവിലെ: മുകളിലെ ബാറിലെ "Cash Drawer" ബട്ടണിൽ ക്ലിക്ക് ചെയ്ത് പെട്ടിയിലുള്ള പ്രാരംഭ ക്യാഷ് സ്ഥിരീകരിക്കുക. (ഇന്നലത്തെ ക്ലോസിംഗ് ക്യാഷ് ഓട്ടോമാറ്റിക്കായി കാണിക്കും.)',
      },
      {
        en: 'During the day: Record Purchase Orders when loads arrive, create Sales Bills for customers, and log daily expenses (food, diesel, wages) under Accounting.',
        ml: 'പകൽ സമയത്ത്: ലോഡ് വരുമ്പോൾ Purchase Order ചേർക്കുക, ഉപഭോക്താക്കൾക്ക് Sales Bill ഉണ്ടാക്കുക, ഭക്ഷണം/ഡീസൽ/കൂലി തുടങ്ങിയ ചെലവുകൾ Accounting-ൽ രേഖപ്പെടുത്തുക.',
      },
      {
        en: 'Payments: Record any customer credit collection in Customers, supplier payouts in Vendors, and driver payouts in Transport Vehicles.',
        ml: 'പേയ്‌മെന്റുകൾ: കസ്റ്റമറിൽ നിന്ന് കിട്ടുന്ന തുക Customers-ലും, സപ്ലയർക്ക് കൊടുക്കുന്ന തുക Vendors-ലും, വണ്ടി കൂലി കൊടുക്കുന്നത് Transport Vehicles-ലും ചേർക്കുക.',
      },
      {
        en: 'Evening: Click "Cash Drawer" → "Close Day", verify today’s summary, enter the actual cash counted in the drawer, and save.',
        ml: 'വൈകുന്നേരം: "Cash Drawer" → "Close Day" തുറന്ന് അന്നത്തെ സംഗ്രഹം പരിശോധിച്ച്, പെട്ടിയിൽ എണ്ണിനോക്കിയ യഥാർത്ഥ ക്യാഷ് നൽകി സേവ് ചെയ്യുക.',
      },
    ],
    tip: {
      en: 'You can open the app in the morning to check stock or reports without being blocked. Just mark Cash Drawer before starting billing!',
      ml: 'രാവിലെ സ്റ്റോക്കോ റിപ്പോർട്ടുകളോ നോക്കാൻ തടസ്സമില്ലാതെ ആപ്പ് തുറക്കാം. ബില്ലിംഗ് തുടങ്ങുന്നതിന് മുമ്പ് Cash Drawer മാർക്ക് ചെയ്താൽ മതി!',
    },
  },
  {
    id: 'login-navigation',
    link: '/',
    icon: 'login',
    title: {
      en: '2. Login, Top Bar & Dark Mode',
      ml: '2. ലോഗിൻ, ടോപ്പ് ബാർ, ഡാർക്ക് മോഡ്',
    },
    summary: {
      en: 'How to sign in, switch themes, and navigate on computer or mobile phone.',
      ml: 'ലോഗിൻ ചെയ്യാനും, തീം മാറ്റാനും, കമ്പ്യൂട്ടറിലോ മൊബൈൽ ഫോണിലോ ആപ്പ് ഉപയോഗിക്കാനും.',
    },
    steps: [
      {
        en: 'Open PosYard and sign in with your Username and Password (no email needed). Accounts are created by Head Office.',
        ml: 'PosYard തുറന്ന് നിങ്ങളുടെ Username-ഉം Password-ഉം നൽകി ലോഗിൻ ചെയ്യുക (ഇമെയിൽ ആവശ്യമില്ല). അക്കൗണ്ടുകൾ Head Office ആണ് ഉണ്ടാക്കുന്നത്.',
      },
      {
        en: 'Top Bar has quick buttons for Cash Drawer (yards only), Help (this manual), Light/Dark Mode (sun/moon icon), and Logout.',
        ml: 'മുകളിലെ ബാറിൽ Cash Drawer, Help (ഈ മാനുവൽ), Light/Dark Mode (സൂര്യൻ/ചന്ദ്രൻ ഐക്കൺ), Logout ബട്ടണുകൾ എപ്പോഴും കാണാം.',
      },
      {
        en: 'On mobile phones, tap the menu icon (☰) at the top-left to switch between modules.',
        ml: 'മൊബൈൽ ഫോണിൽ മുകളിലെ ഇടത് വശത്തുള്ള മെനു ഐക്കണിൽ (☰) അമർത്തി വിവിധ വിഭാഗങ്ങളിലേക്ക് പോകാം.',
      },
      {
        en: 'Forgot your password? Contact Head Office (Super Admin) to reset it immediately.',
        ml: 'പാസ്‌വേഡ് മറന്നുപോയാൽ, ഉടൻ തന്നെ റീസെറ്റ് ചെയ്യാൻ Head Office (Super Admin) മായി ബന്ധപ്പെടുക.',
      },
    ],
  },
  {
    id: 'products',
    link: '/products',
    icon: 'products',
    title: {
      en: '3. Products & Stock Management',
      ml: '3. ഉൽപ്പന്നങ്ങളും സ്റ്റോക്ക് മാനേജ്‌മെന്റും (Products)',
    },
    summary: {
      en: 'Products are shared across all yards, while stock quantity is tracked separately for each yard.',
      ml: 'ഉൽപ്പന്നങ്ങളുടെ പട്ടിക എല്ലാ യാർഡുകൾക്കും പൊതുവാണ്, പക്ഷേ സ്റ്റോക്ക് അളവ് ഓരോ യാർഡിനും പ്രത്യേകം സൂക്ഷിക്കും.',
    },
    steps: [
      {
        en: 'Click "Add Product". Enter Name, Unit (Foot / Ton / Bag / Load), Cost Price, and Margin.',
        ml: '"Add Product" അമർത്തി പേര്, യൂണിറ്റ് (Foot / Ton / Bag / Load), വാങ്ങിയ വില (Cost Price), മാർജിൻ (Margin) എന്നിവ നൽകുക.',
      },
      {
        en: 'Margin can be Percent (%) OR Fixed Amount (₹). Changing Cost, Margin, or Selling Price auto-calculates the other.',
        ml: 'മാർജിൻ ശതമാനം (%) ആയോ നിശ്ചിത തുക (₹) ആയോ നൽകാം. ഇതിൽ ഒന്ന് മാറ്റിയാൽ മറ്റേത് തനിയെ കണക്കുകൂട്ടും.',
      },
      {
        en: 'Click the "Margin" button on any row to quickly update cost or selling price later. Past sales keep their old price and profit safely!',
        ml: 'പിന്നീട് വിലയോ മാർജിനോ മാറ്റാൻ ആ ഉൽപ്പന്നത്തിന്റെ "Margin" ബട്ടൺ ഉപയോഗിക്കുക. പഴയ ബില്ലുകളിലെ വിലയും ലാഭവും മാറില്ല!',
      },
      {
        en: 'Use the Stock icon on a row to Add, Remove (damage/wastage), or Set exact stock for your yard.',
        ml: 'സ്റ്റോക്ക് കൂട്ടാനോ കുറയ്ക്കാനോ (കേടുപാടുകൾ/വേസ്റ്റേജ്) കൃത്യമായ അളവ് സെറ്റ് ചെയ്യാനോ ആ വരിയിലെ Stock ഐക്കൺ ഉപയോഗിക്കുക.',
      },
    ],
    tip: {
      en: 'Use the "Low stock only" switch to quickly see materials running out, or click "Print PDF" for a stock sheet.',
      ml: 'സ്റ്റോക്ക് കുറഞ്ഞവ മാത്രം കാണാൻ "Low stock only" സ്വിച്ച് ഉപയോഗിക്കാം, സ്റ്റോക്ക് റിപ്പോർട്ടിന് "Print PDF" അമർത്താം.',
    },
  },
  {
    id: 'vendors',
    link: '/vendors',
    icon: 'vendors',
    title: {
      en: '4. Vendors, Payouts & Write-off Discounts',
      ml: '4. വെൻഡർമാർ, പേയ്‌മെന്റുകൾ, ഡിസ്കൗണ്ട് / Write-off',
    },
    summary: {
      en: 'Manage suppliers, track credit balances, record partial/full payouts, and record vendor discounts.',
      ml: 'സപ്ലയർമാരെ ചേർക്കാനും, കൊടുക്കാനുള്ള ബാക്കി കാണാനും, പേയ്‌മെന്റുകളും ഡിസ്കൗണ്ടുകളും (Write-off) രേഖപ്പെടുത്താനും.',
    },
    steps: [
      {
        en: 'Click "Add Vendor" to save supplier name, contact, phone, and materials supplied.',
        ml: 'സപ്ലയറുടെ പേര്, ഫോൺ നമ്പർ, വിതരണം ചെയ്യുന്ന സാധനങ്ങൾ എന്നിവ ചേർക്കാൻ "Add Vendor" ക്ലിക്ക് ചെയ്യുക.',
      },
      {
        en: 'Click "Pay" to record money paid to a vendor. Choose Date, Amount Paid, Mode (Cash/UPI/Bank), and Notes.',
        ml: 'പണം കൊടുക്കുന്നത് ചേർക്കാൻ "Pay" ക്ലിക്ക് ചെയ്യുക. തീയതി, കൊടുത്ത തുക, മോഡ് (Cash/UPI/Bank) എന്നിവ നൽകുക.',
      },
      {
        en: 'Got a discount / waiver from the supplier? Enter it in "Write-off / Discount (₹)". It reduces the balance without paying cash!',
        ml: 'സപ്ലയർ തുകയിൽ ഇളവ് തന്നാൽ അത് "Write-off / Discount (₹)" കോളത്തിൽ നൽകുക. ക്യാഷ് കൊടുക്കാതെ തന്നെ ബാക്കി കുറയും!',
      },
      {
        en: 'Click the History icon to see all Purchase Orders & Payouts, filter by date, Edit/Delete any payout, or click "Print PDF".',
        ml: 'പഴയ പർച്ചേസുകളും പേയ്‌മെന്റുകളും കാണാനും, തീയതി പ്രകാരം ഫിൽട്ടർ ചെയ്യാനും, തിരുത്താനും, "Print PDF" എടുക്കാനും History ഐക്കൺ അമർത്തുക.',
      },
    ],
    tip: {
      en: 'Vendors default to Today’s activity. Click the "All" button next to the dates anytime to see full lifetime balances!',
      ml: 'തീയതി ഫിൽട്ടർ തുടക്കത്തിൽ ഇന്നത്തെ വിവരങ്ങളാണ് കാണിക്കുക. മുഴുവൻ ബാക്കിയും കാണാൻ "All" ബട്ടൺ അമർത്തുക!',
    },
  },
  {
    id: 'purchases',
    link: '/purchases',
    icon: 'purchases',
    title: {
      en: '5. Purchase Orders (Incoming Stock)',
      ml: '5. പർച്ചേസ് ഓർഡർ (ലോഡ് വരുമ്പോൾ)',
    },
    summary: {
      en: 'Record wholesale material loads arriving from suppliers. Yard stock increases automatically.',
      ml: 'സപ്ലയറിൽ നിന്ന് മെറ്റീരിയൽ ലോഡ് വരുമ്പോൾ രേഖപ്പെടുത്തുക. യാർഡിലെ സ്റ്റോക്ക് ഓട്ടോമാറ്റിക്കായി കൂടും.',
    },
    steps: [
      {
        en: 'Click "New Purchase Order", select the Vendor (and Yard if you are Head Office), and enter Date.',
        ml: '"New Purchase Order" അമർത്തി Vendor തിരഞ്ഞെടുക്കുക (Head Office ആണെങ്കിൽ Yard-ഉം തിരഞ്ഞെടുക്കണം).',
      },
      {
        en: 'Enter transport Vehicle Number, Driver Name/Phone, and Transporter name if available.',
        ml: 'സാധനം കൊണ്ടുവന്ന വണ്ടിയുടെ നമ്പർ, ഡ്രൈവറുടെ പേര്/ഫോൺ, ട്രാൻസ്പോർട്ടർ വിവരങ്ങൾ എന്നിവ ചേർക്കുക.',
      },
      {
        en: 'Add one or more Products with Quantity (in Foot/Ton) and Rate at purchase time.',
        ml: 'ഒന്നോ അതിലധികമോ ഉൽപ്പന്നങ്ങൾ അളവും (Foot/Ton) വാങ്ങിയ വിലയും സഹിതം ചേർക്കുക.',
      },
      {
        en: 'Optional: Tick "Also update each product’s Cost & Selling Price" if the market rate changed. Save PO — vendor payment is recorded separately in Vendors.',
        ml: 'വില മാറിയിട്ടുണ്ടെങ്കിൽ "update each product’s Cost & Selling Price" ടിക്ക് ചെയ്യാം. സേവ് ചെയ്യുക — സപ്ലയർ പേയ്‌മെന്റ് Vendors പേജിൽ പ്രത്യേകം ചേർക്കാം.',
      },
    ],
    tip: {
      en: 'Cancelling or deleting a Purchase Order automatically subtracts the added stock back from the yard.',
      ml: 'ഒരു Purchase Order ക്യാൻസൽ ചെയ്യുകയോ ഡിലീറ്റ് ചെയ്യുകയോ ചെയ്താൽ, ചേർത്ത സ്റ്റോക്ക് തനിയെ കുറയുന്നതാണ്.',
    },
  },
  {
    id: 'customers',
    link: '/customers',
    icon: 'customers',
    title: {
      en: '6. Customers & Credit Settlements',
      ml: '6. കസ്റ്റമർമാരും കടം തീർപ്പാക്കലും (Customers)',
    },
    summary: {
      en: 'Track Walk-in buyers, Registered construction companies, and Vehicle drivers along with credit dues.',
      ml: 'Walk-in, Registered കമ്പനികൾ, ഡ്രൈവർമാർ എന്നിവരെയും അവരുടെ ക്രെഡിറ്റ് ബാക്കിയും കൃത്യമായി സൂക്ഷിക്കുക.',
    },
    steps: [
      {
        en: 'Click "Add Customer" and select type: Walk-in, Registered Company, or Vehicle Driver.',
        ml: '"Add Customer" ക്ലിക്ക് ചെയ്ത് തരം തിരഞ്ഞെടുക്കുക: Walk-in, Registered Company, അല്ലെങ്കിൽ Vehicle Driver.',
      },
      {
        en: 'When a credit customer pays later (partial or full), click "Settle" to record the payment.',
        ml: 'കടത്തിന് വാങ്ങിയ കസ്റ്റമർ പിന്നീട് പണം തരുമ്പോൾ (മുഴുവനായോ ഭാഗികമായോ) "Settle" ബട്ടൺ അമർത്തി ചേർക്കുക.',
      },
      {
        en: 'Click the History icon to view all credit bills and settlements, filter by date, Edit/Delete any settlement, or Print PDF.',
        ml: 'ബില്ലുകളും അടച്ച തുകയും കാണാനും, തിരുത്താനും, തീയതി പ്രകാരം ഫിൽട്ടർ ചെയ്ത് Print PDF എടുക്കാനും History ഐക്കൺ അമർത്തുക.',
      },
    ],
    tip: {
      en: 'Click "All" beside the date filters to check a customer’s total pending credit from previous days or months.',
      ml: 'പഴയ ദിവസങ്ങളിലെ മുഴുവൻ കടം ബാക്കിയും കാണാൻ തീയതിക്ക് അടുത്തുള്ള "All" ബട്ടൺ അമർത്തുക.',
    },
  },
  {
    id: 'sales',
    link: '/sales',
    icon: 'sales',
    title: {
      en: '7. Sales & Billing (PDF Invoice)',
      ml: '7. സെയിൽസും ബില്ലിംഗും (PDF ഇൻവോയ്‌സ്)',
    },
    summary: {
      en: 'Create quick retail bills with live yard stock checks, discounts, credit tracking, vehicle transport, and PDF printing.',
      ml: 'യാർഡിലെ സ്റ്റോക്ക് നോക്കി വേഗത്തിൽ ബിൽ ഉണ്ടാക്കാനും, ഡിസ്കൗണ്ട്, ക്രെഡിറ്റ്, വണ്ടി കൂലി, PDF പ്രിന്റ് എന്നിവ ചെയ്യാനും.',
    },
    steps: [
      {
        en: 'Click "New Sale Bill". If today’s Cash Drawer isn’t marked yet, a yellow warning will remind you — tap "Mark Petty Cash Now".',
        ml: '"New Sale Bill" അമർത്തുക. ഇന്നത്തെ Cash Drawer മാർക്ക് ചെയ്തിട്ടില്ലെങ്കിൽ മഞ്ഞ മുന്നറിയിപ്പ് കാണിക്കും — അവിടെ തന്നെ മാർക്ക് ചെയ്യാം.',
      },
      {
        en: 'Head Office (Super Admin) must select which Yard the sale belongs to. Stock is checked strictly from that yard.',
        ml: 'Head Office (Super Admin) ആണെങ്കിൽ ഏത് യാർഡിൽ നിന്നാണ് വിൽപ്പന എന്ന് തിരഞ്ഞെടുക്കണം. ആ യാർഡിലെ സ്റ്റോക്ക് ആണ് പരിശോധിക്കുക.',
      },
      {
        en: 'Choose a saved Customer (required for Full Credit or Partial payment) or leave as Walk-in Customer for cash bills.',
        ml: 'ക്രെഡിറ്റ് അല്ലെങ്കിൽ പാതി തുക ബില്ലിന് സേവ് ചെയ്ത Customer-നെ തിരഞ്ഞെടുക്കുക. ഉടൻ പണം കിട്ടുന്ന ബില്ലിന് Walk-in മതി.',
      },
      {
        en: 'Select Products and Quantity. Available yard stock is shown right below each item.',
        ml: 'ഉൽപ്പന്നവും അളവും തിരഞ്ഞെടുക്കുക. ആ യാർഡിൽ ബാക്കിയുള്ള സ്റ്റോക്ക് താഴെ കൃത്യമായി കാണിക്കും.',
      },
      {
        en: 'Optional: Link a Transport Vehicle, enter Transport Cost, and mark Paid Now / Partial / Credit.',
        ml: 'ആവശ്യമെങ്കിൽ Transport Vehicle തിരഞ്ഞെടുത്ത് Transport Cost നൽകുക (Paid Now / Partial / Credit).',
      },
      {
        en: 'Apply Flat (₹) or Percent (%) discount if needed, toggle "Include GST Bill?" (info only — tax is handled outside), and select Bill Payment Type: Paid Now | Partial | Full Credit.',
        ml: 'ആവശ്യമെങ്കിൽ ഡിസ്കൗണ്ട് നൽകുക. "Include GST Bill?" (വിവരത്തിന് മാത്രം) ഓൺ/ഓഫ് ചെയ്യാം. തുടർന്ന് Paid Now / Partial / Full Credit തിരഞ്ഞെടുക്കുക.',
      },
      {
        en: 'Click "Complete Sale & Save". The invoice opens immediately — click "Open PDF Invoice" to view or print.',
        ml: '"Complete Sale & Save" അമർത്തുക. ബിൽ ഉടൻ തുറക്കും — പ്രിന്റ് എടുക്കാൻ "Open PDF Invoice" ക്ലിക്ക് ചെയ്യുക.',
      },
    ],
  },
  {
    id: 'vehicles',
    link: '/vehicles',
    icon: 'vehicles',
    title: {
      en: '8. Transport Vehicles & Driver Payouts',
      ml: '8. ട്രാൻസ്പോർട്ട് വണ്ടികളും കൂലിയും (Transport Vehicles)',
    },
    summary: {
      en: 'Shared list of linked lorries/tippers across all yards. Track trips, transport cost earned, payouts, and balance.',
      ml: 'എല്ലാ യാർഡുകളിലും ഓടുന്ന ലിങ്ക് ചെയ്ത വണ്ടികളും ഡ്രൈവർമാരും. ട്രിപ്പുകളും കൂലി ബാക്കിയും ഇവിടെ കാണാം.',
    },
    steps: [
      {
        en: 'Click "Add Vehicle" to save Vehicle Number, Type (Tipper/Lorry/Pickup), Driver Name, Phone, and Owner.',
        ml: '"Add Vehicle" അമർത്തി വണ്ടി നമ്പർ, തരം, ഡ്രൈവറുടെ പേര്, ഫോൺ എന്നിവ ചേർക്കുക.',
      },
      {
        en: 'Whenever you link that vehicle on a Sale Bill with a Transport Cost, the trip appears automatically here.',
        ml: 'ഒരു സെയിൽസ് ബില്ലിൽ ആ വണ്ടിയും Transport Cost-ഉം ചേർത്താൽ ആ ട്രിപ്പ് ഇവിടെ തനിയെ കാണിക്കും.',
      },
      {
        en: 'Click "Pay" to settle full or partial transport charges (from a Yard or Head Office).',
        ml: 'വണ്ടി കൂലി മുഴുവനായോ ഭാഗികമായോ കൊടുക്കാൻ "Pay" ബട്ടൺ ഉപയോഗിക്കുക (യാർഡിൽ നിന്നോ Head Office-ൽ നിന്നോ കൊടുക്കാം).',
      },
      {
        en: 'Click the History icon to check all trips & payouts, filter by date, edit/delete payouts, or Print PDF.',
        ml: 'ട്രിപ്പുകളും പേയ്‌മെന്റുകളും കാണാനും, തിരുത്താനും, തീയതി ഫിൽട്ടർ ചെയ്ത് Print PDF എടുക്കാനും History ഐക്കൺ അമർത്തുക.',
      },
    ],
  },
  {
    id: 'cash-drawer',
    link: '/accounting',
    icon: 'cash',
    title: {
      en: '9. Cash Drawer (Opening & Closing Cash)',
      ml: '9. ക്യാഷ് ഡ്രോയർ (രാവിലെ തുറക്കലും വൈകുന്നേരം അടയ്ക്കലും)',
    },
    summary: {
      en: 'Daily physical cash-in-hand tracking for each yard. Shared bank balances are NOT asked here.',
      ml: 'ഓരോ യാർഡിന്റെയും കയ്യിലുള്ള യഥാർത്ഥ ക്യാഷ് (Petty Cash) കണക്ക്. ബാങ്ക് ബാലൻസ് ഇവിടെ ചോദിക്കില്ല.',
    },
    steps: [
      {
        en: 'Click "Cash Drawer" in the top bar anytime. Amber (!) means opening isn’t marked yet; Blue means open; Green (✓) means closed for today.',
        ml: 'മുകളിലെ ബാറിലെ "Cash Drawer" ബട്ടൺ എപ്പോൾ വേണമെങ്കിലും തുറക്കാം. മഞ്ഞ (!) = രാവിലെ മാർക്ക് ചെയ്തിട്ടില്ല, നീല = ഓപ്പൺ, പച്ച (✓) = ഇന്ന് ക്ലോസ് ചെയ്തു.',
      },
      {
        en: 'Morning Opening tab: Confirm yesterday’s expected cash or type the actual amount if different (with a short reason).',
        ml: 'Morning Opening ടാബ്: ഇന്നലത്തെ ബാക്കി ക്യാഷ് ശരിയാണെങ്കിൽ സേവ് ചെയ്യുക, വ്യത്യാസമുണ്ടെങ്കിൽ കാരണത്തോടൊപ്പം യഥാർത്ഥ തുക നൽകുക.',
      },
      {
        en: 'Close Day tab: Review today’s Total Sales, Credit Sales, Settlements, Vendor/Vehicle Cash Payouts, Daily Expenses, Transport Cost/Pending, and Expected Cash in Hand.',
        ml: 'Close Day ടാബ്: അന്നത്തെ ആകെ സെയിൽ, ക്രെഡിറ്റ്, സെറ്റിൽമെന്റുകൾ, പേയ്‌മെന്റുകൾ, ചെലവുകൾ, ട്രാൻസ്പോർട്ട് ബാക്കി, കയ്യിലിരിക്കേണ്ട ക്യാഷ് എന്നിവ ഒറ്റനോട്ടത്തിൽ കാണാം.',
      },
      {
        en: 'Enter the actual cash counted at closing, click "Close Day & Save Cash", and optionally click "Print Cash PDF".',
        ml: 'വൈകുന്നേരം എണ്ണിയ യഥാർത്ഥ ക്യാഷ് നൽകി "Close Day & Save Cash" അമർത്തുക. വേണമെങ്കിൽ "Print Cash PDF" എടുക്കാം.',
      },
    ],
  },
  {
    id: 'accounting',
    link: '/accounting',
    icon: 'accounting',
    title: {
      en: '10. Accounting & Cash Book (Detailed Guide)',
      ml: '10. അക്കൗണ്ടിംഗും ക്യാഷ് ബുക്കും (വിശദമായ ഗൈഡ്)',
    },
    summary: {
      en: 'Every sale, purchase, settlement, vendor payout, vehicle payout, and daily expense is automatically combined here so you can check cash, profit, and audit records in one place.',
      ml: 'എല്ലാ സെയിൽസും പർച്ചേസുകളും സെറ്റിൽമെന്റുകളും പേയ്‌മെന്റുകളും ദൈനംദിന ചെലവുകളും ഓട്ടോമാറ്റിക്കായി ഇവിടെ ഒന്നിച്ചു കാണാം. ക്യാഷും ലാഭവും ഓഡിറ്റ് വിവരങ്ങളും ഒരിടത്ത് നിന്ന് പരിശോധിക്കാം.',
    },
    steps: [
      {
        en: 'Pick a Period at the top first (Today / 7 Days / This Month / All Time or custom From–To dates). All 5 tabs follow the selected date range.',
        ml: 'ആദ്യം മുകളിലെ Period തിരഞ്ഞെടുക്കുക (Today / 7 Days / This Month / All Time അല്ലെങ്കിൽ ഇഷ്ടമുള്ള From–To തീയതികൾ). 5 ടാബുകളും ഈ തീയതി അനുസരിച്ചാണ് കാണിക്കുക.',
      },
      {
        en: 'Starting Cash button (top right): Set your very first opening Cash in Hand and Bank balance once when starting PosYard. After that, balances carry forward automatically every day.',
        ml: 'Starting Cash ബട്ടൺ (മുകളിൽ വലത്): ആദ്യമായി ആപ്പ് തുടങ്ങുമ്പോൾ കയ്യിലുള്ള പ്രാരംഭ ക്യാഷും ബാങ്ക് ബാലൻസും ഒരിക്കൽ മാത്രം സെറ്റ് ചെയ്യുക. പിന്നീട് ഓരോ ദിവസവും ബാക്കി തനിയെ വരും.',
      },
      {
        en: 'Summary tab: Quick dashboard showing Cash in Hand (Drawer), Money Received (In), Money Paid Out, Net Profit/Loss, Bank/UPI Balance, Customer Dues, Stock Value, Pending to Pay (Vendors + Vehicles), Cash Flow chart, Expense chart, and Profit & Loss Statement.',
        ml: 'Summary ടാബ്: കയ്യിലുള്ള ക്യാഷ്, ലഭിച്ച തുക, കൊടുത്ത തുക, ലാഭം/നഷ്ടം, ബാങ്ക് ബാലൻസ്, കസ്റ്റമർ ബാക്കി, സ്റ്റോക്ക് മൂല്യം, കൊടുക്കാനുള്ള ബാക്കി, ചാർട്ടുകൾ, ലാഭനഷ്ട കണക്ക് (P&L) എന്നിവ ഇവിടെ കാണാം.',
      },
      {
        en: 'All Money In / Out tab: Every single transaction from Sales, Purchases, Customers, Vendors, Vehicles, and Expenses appears here in one place with a running Cash Balance. Click the Eye icon on any row to see its Debit/Credit breakdown. Use Print Day Book for PDF.',
        ml: 'All Money In / Out ടാബ്: സെയിൽസ്, പർച്ചേസ്, കസ്റ്റമർ/വെൻഡർ/വണ്ടി പേയ്‌മെന്റുകൾ, ചെലവുകൾ എന്നിവയെല്ലാം Running Cash Balance സഹിതം ഒരൊറ്റ പട്ടികയിൽ കാണാം. ഏത് വരിയിലെയും Eye ഐക്കൺ അമർത്തിയാൽ അതിന്റെ Debit/Credit കാണാം. Print Day Book അമർത്തി PDF എടുക്കാം.',
      },
      {
        en: 'Cash Drawer tab: Shows ONLY physical Cash-in-Hand movements (ignores Bank/UPI) plus the Daily Cash Drawer Log comparing morning opening & evening closing counts. Includes quick buttons for Cash Expense, Cash In, and Cash ↔ Bank transfer.',
        ml: 'Cash Drawer ടാബ്: കയ്യിലെ യഥാർത്ഥ ക്യാഷ് ഇടപാടുകൾ മാത്രം (ബാങ്ക്/UPI ഒഴിവാക്കി) കാണാം. കൂടാതെ രാവിലെ/വൈകുന്നേരം ക്യാഷ് എണ്ണം ലോഗും, പെട്ടെന്ന് Cash Expense, Cash In, Cash ↔ Bank മാറ്റം ചേർക്കാനുള്ള ബട്ടണുകളും ഉണ്ട്.',
      },
      {
        en: 'Expenses & Income tab: Record manual day-to-day yard expenses or extra income (see the Category Guide below). Click the pencil icon to edit or trash icon to soft-delete any entry.',
        ml: 'Expenses & Income ടാബ്: ദൈനംദിന യാർഡ് ചെലവുകളും മറ്റ് വരുമാനങ്ങളും ഇവിടെ ചേർക്കാം (താഴെയുള്ള കാറ്റഗറി ഗൈഡ് കാണുക). ഏത് എൻട്രിയും പിന്നീട് തിരുത്തുകയോ ഡിലീറ്റ് ചെയ്യുകയോ ചെയ്യാം.',
      },
      {
        en: 'Audit Journal (Dr / Cr) tab: Advanced double-entry accounting register created automatically for accountants and auditors. Shows every Debit (Dr) and Credit (Cr) line and confirms "Balanced ✓" when Total Debit equals Total Credit.',
        ml: 'Audit Journal (Dr / Cr) ടാബ്: ഓഡിറ്റർമാർക്കും അക്കൗണ്ടന്റുമാർക്കുമുള്ള ഡബിൾ-എൻട്രി രജിസ്റ്റർ. എല്ലാ Debit (Dr), Credit (Cr) എൻട്രികളും തനിയെ ഉണ്ടാകും; രണ്ടും തുല്യമാണെന്ന് "Balanced ✓" എന്ന് കാണിക്കും.',
      },
      {
        en: 'Voucher Types explained simply — Payment = money going out (expense), Receipt = money coming in (income), Contra = moving money between Cash Drawer and Bank/UPI (does not change profit), Journal = manual adjustment between two accounts.',
        ml: 'Voucher Types എളുപ്പത്തിൽ — Payment = പുറത്തേക്ക് കൊടുക്കുന്ന പണം (ചെലവ്), Receipt = അകത്തേക്ക് വരുന്ന പണം (വരുമാനം), Contra = ക്യാഷ് പെട്ടിക്കും ബാങ്കിനും ഇടയിലുള്ള പണം മാറ്റൽ (ലാഭനഷ്ടത്തെ ബാധിക്കില്ല), Journal = രണ്ട് അക്കൗണ്ടുകൾ തമ്മിലുള്ള അഡ്ജസ്റ്റ്മെന്റ്.',
      },
    ],
    categoriesTitle: {
      en: 'Accounting Categories Guide (What to Use for Each Expense / Income)',
      ml: 'അക്കൗണ്ടിംഗ് കാറ്റഗറി ഗൈഡ് (ഓരോ ചെലവിനും വരുമാനത്തിനും ഏത് തിരഞ്ഞെടുക്കണം)',
    },
    categories: [
      {
        name: { en: 'Food & Tea', ml: 'Food & Tea (ഭക്ഷണവും ചായയും)' },
        desc: {
          en: 'Staff tea, snacks, lunch, drinking water, or meals bought for drivers/workers.',
          ml: 'ജോലിക്കാർക്കും ഡ്രൈവർമാർക്കും വാങ്ങുന്ന ചായ, പലഹാരം, ഉച്ചഭക്ഷണം, കുടിവെള്ളം എന്നിവ.',
        },
      },
      {
        name: { en: 'Donation', ml: 'Donation (സംഭാവന)' },
        desc: {
          en: 'Charity, local festival contributions, community events, or temple/church/mosque donations.',
          ml: 'ചാരിറ്റി, നാട്ടിലെ ഉത്സവ/ക്ലബ് സംഭാവനകൾ, ആരാധനാലയ സംഭാവനകൾ എന്നിവ.',
        },
      },
      {
        name: { en: 'Fuel / Diesel', ml: 'Fuel / Diesel (ഡീസൽ / പെട്രോൾ)' },
        desc: {
          en: 'Diesel or petrol bought for yard loader, tipper, JCB, generator, or staff bikes.',
          ml: 'യാർഡിലെ ലോഡർ, ടിപ്പർ, ജെസിബി, ജനറേറ്റർ, അല്ലെങ്കിൽ സ്റ്റാഫ് വാഹനങ്ങൾക്കുള്ള ഇന്ധനം.',
        },
      },
      {
        name: { en: 'Staff Wages', ml: 'Staff Wages (ശമ്പളം / കൂലി)' },
        desc: {
          en: 'Daily worker wages, weekly advances, monthly salaries, or festival bonuses.',
          ml: 'ദിവസക്കൂലി, ആഴ്ചപ്പടി, മാസശമ്പളം, അഡ്വാൻസ്, ബോണസ് എന്നിവ.',
        },
      },
      {
        name: { en: 'Loading / Unloading', ml: 'Loading / Unloading (കയറ്റിറക്ക് കൂലി)' },
        desc: {
          en: 'Labor charges paid to workers for loading or unloading sand, metal, cement, or steel.',
          ml: 'മണൽ, മെറ്റൽ, സിമന്റ്, കമ്പി എന്നിവ കയറ്റാനും ഇറക്കാനും കൊടുക്കുന്ന ചുമട്ടു കൂലി.',
        },
      },
      {
        name: { en: 'Electricity', ml: 'Electricity (കറന്റ് ബിൽ)' },
        desc: {
          en: 'Yard electricity bills, motor/crusher power charges, or electrical bulb/wire repairs.',
          ml: 'യാർഡ് വൈദ്യുതി ബിൽ, മോട്ടോർ കറന്റ് ചാർജ്, ബൾബ്/വയറിംഗ് ചെലവുകൾ.',
        },
      },
      {
        name: { en: 'Rent', ml: 'Rent (വാടക)' },
        desc: {
          en: 'Monthly rent paid for the yard land, office room, godown, or parked machinery.',
          ml: 'യാർഡ് സ്ഥലത്തിന്റെയോ ഓഫീസിന്റെയോ ഗോഡൗണിന്റെയോ വാടക.',
        },
      },
      {
        name: { en: 'Vehicle Maintenance', ml: 'Vehicle Maintenance (വണ്ടി അറ്റകുറ്റപ്പണി)' },
        desc: {
          en: 'Puncture repair, tire change, oil service, spare parts, or washing for yard vehicles.',
          ml: 'ടയർ പഞ്ചർ, ഓയിൽ സർവീസ്, സ്പെയർ പാർട്സ്, വർക്ക്‌ഷോപ്പ് പണികൾ, വാഹനം കഴുകൽ.',
        },
      },
      {
        name: { en: 'Office Supplies', ml: 'Office Supplies (ഓഫീസ് സാമഗ്രികൾ)' },
        desc: {
          en: 'Bill books, printer paper, toner, pens, phone recharge, internet bill, or weighbridge slip pads.',
          ml: 'ബിൽ ബുക്ക്, പേപ്പർ, മഷി, പേന, ഫോൺ/ഇന്റർനെറ്റ് റീചാർജ്, വേയ്‌ബ്രിഡ്ജ് സ്ലിപ്പുകൾ.',
        },
      },
      {
        name: { en: 'Other Income', ml: 'Other Income (മറ്റ് വരുമാനങ്ങൾ)' },
        desc: {
          en: 'Use with "Receipt" voucher for extra money received outside normal sales (e.g., scrap sale, rent received, commission).',
          ml: 'സാധാരണ സെയിൽസിന് പുറമെ കിട്ടുന്ന വരുമാനം "Receipt" ആയി ചേർക്കാൻ (ഉദാ: സ്ക്രാപ്പ് വിൽപ്പന, കമ്മീഷൻ, വാടക വരുമാനം).',
        },
      },
      {
        name: { en: 'Other', ml: 'Other (മറ്റുള്ളവ — പ്രത്യേകം വ്യക്തമാക്കുക)' },
        desc: {
          en: 'Anything that does not fit above (e.g., gate repair, CCTV, fine, uniform). You must fill in "Specify Other Category Details" so audits stay clear.',
          ml: 'മുകളിൽ ഇല്ലാത്ത ഏതെങ്കിലും ചെലവോ വരുമാനമോ (ഉദാ: ഗേറ്റ് പണി, സിസിടിവി, യൂണിഫോം). ഓഡിറ്റിംഗിനായി "Specify Other Category Details" കോളത്തിൽ വിവരം നിർബന്ധമായി എഴുതണം.',
        },
      },
      {
        name: { en: 'Cash ↔ Bank Transfer (Contra)', ml: 'Cash ↔ Bank മാറ്റം (Contra)' },
        desc: {
          en: 'Moving money from Cash Drawer to Bank or withdrawing Bank cash into the Drawer. It keeps your Cash Drawer accurate without counting as an expense or income.',
          ml: 'ഡ്രോയറിൽ നിന്ന് ബാങ്കിൽ പണം ഇടുന്നതും, ബാങ്കിൽ നിന്ന് എടുത്ത് ഡ്രോയറിൽ വെക്കുന്നതും. ഇത് ലാഭനഷ്ടത്തെ ബാധിക്കില്ല; ക്യാഷ് കൃത്യമാക്കാൻ മാത്രം.',
        },
      },
    ],
    tip: {
      en: 'Important: A Credit Sale is NOT a loss! It counts as Sales Income right away and sits under "Customer Dues" until the customer pays. Also, always record vendor/customer/vehicle payments in their own screens (Vendors / Customers / Transport Vehicles) — they appear in Accounting automatically!',
      ml: 'പ്രധാനം: ക്രെഡിറ്റ് സെയിൽ ഒരു നഷ്ടമല്ല! അത് ഉടൻ വരുമാനമായി കണക്കാക്കുകയും കസ്റ്റമർ പണം തരുന്നത് വരെ "Customer Dues"-ൽ കാണിക്കുകയും ചെയ്യും. വെൻഡർ/കസ്റ്റമർ/വണ്ടി പേയ്‌മെന്റുകൾ അവരവരുടെ പേജുകളിൽ തന്നെ ചേർത്താൽ Accounting-ൽ തനിയെ വരും — ഇവിടെ വീണ്ടും ചേർക്കരുത്!',
    },
  },
  {
    id: 'reports',
    link: '/reports',
    icon: 'reports',
    title: {
      en: '11. Reports Center & Printable PDFs',
      ml: '11. റിപ്പോർട്ടുകളും PDF പ്രിന്റിംഗും (Reports)',
    },
    summary: {
      en: 'Generate clean tabular PDF reports for every module using date ranges and entity filters.',
      ml: 'തീയതിയും മറ്റ് ഫിൽട്ടറുകളും ഉപയോഗിച്ച് എല്ലാ വിഭാഗങ്ങളുടെയും PDF റിപ്പോർട്ടുകൾ എടുക്കാം.',
    },
    steps: [
      {
        en: 'Open "Reports" in the sidebar and choose any report (Sales, Profit & Margin, Daily Summary, Purchases, Stock, All Payments, Vendors, Customers, Vehicles, Day Book, Journal, P&L).',
        ml: 'സൈഡ്ബാറിലെ "Reports" തുറന്ന് ആവശ്യമുള്ള റിപ്പോർട്ട് തിരഞ്ഞെടുക്കുക.',
      },
      {
        en: 'Pick a quick date range (Today / Yesterday / Last 7 Days / This Month / All Time) or exact From/To dates.',
        ml: 'തീയതി തിരഞ്ഞെടുക്കുക (Today / Yesterday / Last 7 Days / This Month / All Time അല്ലെങ്കിൽ ഇഷ്ടമുള്ള From/To).',
      },
      {
        en: 'Filter by Vendor, Customer, Product, Transport Vehicle, Category, Status, or Payment Mode, then click "Generate Printable PDF".',
        ml: 'Vendor, Customer, Product, Vehicle, Category, Status എന്നിവ തിരഞ്ഞെടുത്ത് "Generate Printable PDF" ക്ലിക്ക് ചെയ്യുക.',
      },
    ],
  },
  {
    id: 'super-admin',
    link: '/',
    icon: 'admin',
    title: {
      en: '12. Head Office (Super Admin) Guide',
      ml: '12. Head Office (Super Admin) ഗൈഡ്',
    },
    summary: {
      en: 'How Head Office monitors all yards, manages user accounts, resets passwords, and makes consolidated payments.',
      ml: 'എല്ലാ യാർഡുകളും നിരീക്ഷിക്കാനും, യൂസർ അക്കൗണ്ടുകൾ ഉണ്ടാക്കാനും, പാസ്‌വേഡ് റീസെറ്റ് ചെയ്യാനും, സംയുക്ത പേയ്‌മെന്റുകൾ നടത്താനും.',
    },
    steps: [
      {
        en: 'Use the "Viewing Yard" dropdown at the top to see "All Yards (Consolidated)" or filter the entire app to one specific yard.',
        ml: 'മുകളിലെ "Viewing Yard" ഡ്രോപ്പ്ഡൗൺ ഉപയോഗിച്ച് എല്ലാ യാർഡുകളും ഒന്നിച്ചോ ഒരു പ്രത്യേക യാർഡ് മാത്രമായോ കാണാം.',
      },
      {
        en: 'Click "Manage Yards" in the sidebar to add new yard logins, edit accounts, soft-delete yards, or click the Key icon to reset ANY user’s password.',
        ml: 'സൈഡ്ബാറിലെ "Manage Yards" തുറന്ന് പുതിയ യാർഡ് ചേർക്കാനും, തിരുത്താനും, Key ഐക്കൺ അമർത്തി ഏത് യൂസറുടെയും പാസ്‌വേഡ് റീസെറ്റ് ചെയ്യാനും കഴിയും.',
      },
      {
        en: 'Head Office cannot record Sales or Purchases directly — always select which Yard the bill/PO belongs to.',
        ml: 'Head Office-ന് നേരിട്ട് സെയിൽസോ പർച്ചേസോ ചെയ്യാനാവില്ല — എപ്പോഴും ഏത് യാർഡിലേക്കാണെന്ന് തിരഞ്ഞെടുക്കണം.',
      },
      {
        en: 'Head Office CAN record consolidated payouts to Vendors, Customers, and Transport Vehicles (shown as "Head Office" in ledgers).',
        ml: 'എന്നാൽ സപ്ലയർമാർ, കസ്റ്റമർമാർ, ട്രാൻസ്പോർട്ട് വണ്ടികൾ എന്നിവർക്കുള്ള സംയുക്ത പേയ്‌മെന്റുകൾ Head Office-ൽ നിന്ന് രേഖപ്പെടുത്താം.',
      },
    ],
  },
  {
    id: 'faq',
    link: '/settings',
    icon: 'faq',
    title: {
      en: '13. Common Questions & Quick Fixes',
      ml: '13. സാധാരണ സംശയങ്ങളും പരിഹാരങ്ങളും (FAQ)',
    },
    summary: {
      en: 'Quick answers if something looks missing or wrong.',
      ml: 'എന്തെങ്കിലും കാണുന്നില്ലെങ്കിലോ തെറ്റായെങ്കിലോ പെട്ടെന്നുള്ള പരിഹാരങ്ങൾ.',
    },
    steps: [
      {
        en: '“Why are my old Sales / POs / Vendor balances not showing?” → Tables default to Today. Click the "All" button next to the date filter!',
        ml: '“പഴയ സെയിൽസും ബാക്കിയും കാണുന്നില്ലല്ലോ?” → ടേബിളുകൾ തുടക്കത്തിൽ ഇന്നത്തെ വിവരങ്ങളാണ് കാണിക്കുന്നത്. തീയതിക്ക് അടുത്തുള്ള "All" ബട്ടൺ അമർത്തുക!',
      },
      {
        en: '“Can I delete something by mistake and lose history?” → No! Every delete in PosYard is a safe soft delete; past reports stay accurate.',
        ml: '“തെറ്റായി ഡിലീറ്റ് ചെയ്താൽ പഴയ കണക്കുകൾ നഷ്ടപ്പെടുമോ?” → ഇല്ല! എല്ലാം സുരക്ഷിതമായ Soft Delete ആണ്; പഴയ റിപ്പോർട്ടുകൾ കൃത്യമായിരിക്കും.',
      },
      {
        en: '“I entered a wrong payment amount.” → Open that Vendor / Customer / Vehicle History popup and click the Edit (pencil) icon beside the payment!',
        ml: '“പേയ്‌മെന്റ് തുക തെറ്റായി ചേർത്തു.” → ആ Vendor / Customer / Vehicle-ന്റെ History തുറന്ന് പേയ്‌മെന്റിന് അടുത്തുള്ള Edit (പെൻസിൽ) ഐക്കൺ അമർത്തി മാറ്റുക!',
      },
      {
        en: '“Where is Dark Mode?” → Click the sun/moon icon in the top bar or open Settings in the sidebar.',
        ml: '“Dark Mode എവിടെയാണ്?” → മുകളിലെ ബാറിലെ സൂര്യൻ/ചന്ദ്രൻ ഐക്കണിൽ ക്ലിക്ക് ചെയ്യുക അല്ലെങ്കിൽ Settings തുറക്കുക.',
      },
    ],
  },
];
