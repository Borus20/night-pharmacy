/**
 * Country for the regional leaderboard, without asking the player anything.
 * The server prefers the country of the request's IP (from its CDN); this browser-side guess is the
 * fallback: the device time zone, then the region in the browser language (e.g. "pt-BR" → BR).
 * Nothing here leaves the device except the two-letter code.
 */

// IANA time zone → ISO 3166-1 alpha-2. Covers the zones nearly every device reports.
const TZ: Record<string, string> = {
  // Europe
  'Europe/London': 'GB', 'Europe/Belfast': 'GB', 'Europe/Dublin': 'IE', 'Europe/Lisbon': 'PT', 'Atlantic/Madeira': 'PT',
  'Atlantic/Azores': 'PT', 'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES', 'Africa/Ceuta': 'ES', 'Europe/Paris': 'FR',
  'Europe/Brussels': 'BE', 'Europe/Amsterdam': 'NL', 'Europe/Luxembourg': 'LU', 'Europe/Berlin': 'DE', 'Europe/Busingen': 'DE',
  'Europe/Zurich': 'CH', 'Europe/Vienna': 'AT', 'Europe/Rome': 'IT', 'Europe/Malta': 'MT', 'Europe/Monaco': 'MC',
  'Europe/Andorra': 'AD', 'Europe/San_Marino': 'SM', 'Europe/Vatican': 'VA', 'Europe/Vaduz': 'LI', 'Europe/Copenhagen': 'DK',
  'Europe/Oslo': 'NO', 'Europe/Stockholm': 'SE', 'Europe/Helsinki': 'FI', 'Europe/Mariehamn': 'AX', 'Atlantic/Reykjavik': 'IS',
  'Europe/Warsaw': 'PL', 'Europe/Prague': 'CZ', 'Europe/Bratislava': 'SK', 'Europe/Budapest': 'HU', 'Europe/Ljubljana': 'SI',
  'Europe/Zagreb': 'HR', 'Europe/Sarajevo': 'BA', 'Europe/Belgrade': 'RS', 'Europe/Podgorica': 'ME', 'Europe/Skopje': 'MK',
  'Europe/Tirane': 'AL', 'Europe/Athens': 'GR', 'Europe/Sofia': 'BG', 'Europe/Bucharest': 'RO', 'Europe/Chisinau': 'MD',
  'Europe/Kiev': 'UA', 'Europe/Kyiv': 'UA', 'Europe/Uzhgorod': 'UA', 'Europe/Zaporozhye': 'UA', 'Europe/Simferopol': 'UA',
  'Europe/Minsk': 'BY', 'Europe/Vilnius': 'LT', 'Europe/Riga': 'LV', 'Europe/Tallinn': 'EE', 'Europe/Istanbul': 'TR',
  'Asia/Istanbul': 'TR', 'Asia/Nicosia': 'CY', 'Europe/Nicosia': 'CY', 'Asia/Famagusta': 'CY', 'Europe/Gibraltar': 'GI',
  'Europe/Isle_of_Man': 'IM', 'Europe/Jersey': 'JE', 'Europe/Guernsey': 'GG', 'Atlantic/Faroe': 'FO',
  // Russia & Central Asia & Caucasus
  'Europe/Moscow': 'RU', 'Europe/Kaliningrad': 'RU', 'Europe/Samara': 'RU', 'Europe/Volgograd': 'RU', 'Europe/Saratov': 'RU',
  'Europe/Ulyanovsk': 'RU', 'Europe/Astrakhan': 'RU', 'Europe/Kirov': 'RU', 'Asia/Yekaterinburg': 'RU', 'Asia/Omsk': 'RU',
  'Asia/Novosibirsk': 'RU', 'Asia/Barnaul': 'RU', 'Asia/Tomsk': 'RU', 'Asia/Novokuznetsk': 'RU', 'Asia/Krasnoyarsk': 'RU',
  'Asia/Irkutsk': 'RU', 'Asia/Chita': 'RU', 'Asia/Yakutsk': 'RU', 'Asia/Khandyga': 'RU', 'Asia/Vladivostok': 'RU',
  'Asia/Ust-Nera': 'RU', 'Asia/Magadan': 'RU', 'Asia/Sakhalin': 'RU', 'Asia/Srednekolymsk': 'RU', 'Asia/Kamchatka': 'RU',
  'Asia/Anadyr': 'RU', 'Asia/Almaty': 'KZ', 'Asia/Qostanay': 'KZ', 'Asia/Aqtobe': 'KZ', 'Asia/Aqtau': 'KZ', 'Asia/Atyrau': 'KZ',
  'Asia/Oral': 'KZ', 'Asia/Qyzylorda': 'KZ', 'Asia/Tashkent': 'UZ', 'Asia/Samarkand': 'UZ', 'Asia/Bishkek': 'KG',
  'Asia/Dushanbe': 'TJ', 'Asia/Ashgabat': 'TM', 'Asia/Tbilisi': 'GE', 'Asia/Yerevan': 'AM', 'Asia/Baku': 'AZ',
  // Middle East
  'Asia/Jerusalem': 'IL', 'Asia/Tel_Aviv': 'IL', 'Asia/Gaza': 'PS', 'Asia/Hebron': 'PS', 'Asia/Beirut': 'LB',
  'Asia/Damascus': 'SY', 'Asia/Amman': 'JO', 'Asia/Baghdad': 'IQ', 'Asia/Kuwait': 'KW', 'Asia/Riyadh': 'SA',
  'Asia/Bahrain': 'BH', 'Asia/Qatar': 'QA', 'Asia/Dubai': 'AE', 'Asia/Muscat': 'OM', 'Asia/Aden': 'YE', 'Asia/Tehran': 'IR',
  // South & Southeast & East Asia
  'Asia/Kabul': 'AF', 'Asia/Karachi': 'PK', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Kathmandu': 'NP',
  'Asia/Katmandu': 'NP', 'Asia/Thimphu': 'BT', 'Asia/Dhaka': 'BD', 'Asia/Colombo': 'LK', 'Indian/Maldives': 'MV',
  'Asia/Yangon': 'MM', 'Asia/Rangoon': 'MM', 'Asia/Bangkok': 'TH', 'Asia/Vientiane': 'LA', 'Asia/Phnom_Penh': 'KH',
  'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Kuching': 'MY', 'Asia/Singapore': 'SG',
  'Asia/Brunei': 'BN', 'Asia/Jakarta': 'ID', 'Asia/Pontianak': 'ID', 'Asia/Makassar': 'ID', 'Asia/Jayapura': 'ID',
  'Asia/Dili': 'TL', 'Asia/Manila': 'PH', 'Asia/Shanghai': 'CN', 'Asia/Urumqi': 'CN', 'Asia/Chongqing': 'CN',
  'Asia/Harbin': 'CN', 'Asia/Hong_Kong': 'HK', 'Asia/Macau': 'MO', 'Asia/Taipei': 'TW', 'Asia/Ulaanbaatar': 'MN',
  'Asia/Hovd': 'MN', 'Asia/Choibalsan': 'MN', 'Asia/Seoul': 'KR', 'Asia/Pyongyang': 'KP', 'Asia/Tokyo': 'JP',
  // Africa
  'Africa/Cairo': 'EG', 'Africa/Tripoli': 'LY', 'Africa/Tunis': 'TN', 'Africa/Algiers': 'DZ', 'Africa/Casablanca': 'MA',
  'Africa/El_Aaiun': 'EH', 'Africa/Khartoum': 'SD', 'Africa/Juba': 'SS', 'Africa/Addis_Ababa': 'ET', 'Africa/Asmara': 'ER',
  'Africa/Djibouti': 'DJ', 'Africa/Mogadishu': 'SO', 'Africa/Nairobi': 'KE', 'Africa/Kampala': 'UG', 'Africa/Kigali': 'RW',
  'Africa/Bujumbura': 'BI', 'Africa/Dar_es_Salaam': 'TZ', 'Africa/Lagos': 'NG', 'Africa/Accra': 'GH', 'Africa/Abidjan': 'CI',
  'Africa/Dakar': 'SN', 'Africa/Bamako': 'ML', 'Africa/Ouagadougou': 'BF', 'Africa/Niamey': 'NE', 'Africa/Ndjamena': 'TD',
  'Africa/Douala': 'CM', 'Africa/Libreville': 'GA', 'Africa/Kinshasa': 'CD', 'Africa/Lubumbashi': 'CD', 'Africa/Brazzaville': 'CG',
  'Africa/Luanda': 'AO', 'Africa/Lusaka': 'ZM', 'Africa/Harare': 'ZW', 'Africa/Maputo': 'MZ', 'Africa/Blantyre': 'MW',
  'Africa/Windhoek': 'NA', 'Africa/Gaborone': 'BW', 'Africa/Johannesburg': 'ZA', 'Africa/Maseru': 'LS', 'Africa/Mbabane': 'SZ',
  'Indian/Antananarivo': 'MG', 'Indian/Mauritius': 'MU', 'Indian/Reunion': 'RE', 'Africa/Conakry': 'GN', 'Africa/Freetown': 'SL',
  'Africa/Monrovia': 'LR', 'Africa/Lome': 'TG', 'Africa/Porto-Novo': 'BJ', 'Africa/Nouakchott': 'MR', 'Africa/Banjul': 'GM',
  'Atlantic/Cape_Verde': 'CV',
  // Americas
  'America/New_York': 'US', 'America/Detroit': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Boise': 'US',
  'America/Phoenix': 'US', 'America/Los_Angeles': 'US', 'America/Anchorage': 'US', 'America/Juneau': 'US', 'Pacific/Honolulu': 'US',
  'America/Indiana/Indianapolis': 'US', 'America/Kentucky/Louisville': 'US', 'America/Puerto_Rico': 'PR',
  'America/Toronto': 'CA', 'America/Montreal': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Winnipeg': 'CA',
  'America/Regina': 'CA', 'America/Halifax': 'CA', 'America/St_Johns': 'CA', 'America/Moncton': 'CA', 'America/Whitehorse': 'CA',
  'America/Mexico_City': 'MX', 'America/Cancun': 'MX', 'America/Merida': 'MX', 'America/Monterrey': 'MX', 'America/Chihuahua': 'MX',
  'America/Mazatlan': 'MX', 'America/Hermosillo': 'MX', 'America/Tijuana': 'MX', 'America/Guatemala': 'GT', 'America/Belize': 'BZ',
  'America/El_Salvador': 'SV', 'America/Tegucigalpa': 'HN', 'America/Managua': 'NI', 'America/Costa_Rica': 'CR',
  'America/Panama': 'PA', 'America/Havana': 'CU', 'America/Jamaica': 'JM', 'America/Port-au-Prince': 'HT',
  'America/Santo_Domingo': 'DO', 'America/Port_of_Spain': 'TT', 'America/Barbados': 'BB', 'America/Nassau': 'BS',
  'America/Bogota': 'CO', 'America/Caracas': 'VE', 'America/Guyana': 'GY', 'America/Paramaribo': 'SR', 'America/Cayenne': 'GF',
  'America/Guayaquil': 'EC', 'Pacific/Galapagos': 'EC', 'America/Lima': 'PE', 'America/La_Paz': 'BO', 'America/Santiago': 'CL',
  'America/Punta_Arenas': 'CL', 'Pacific/Easter': 'CL', 'America/Asuncion': 'PY', 'America/Montevideo': 'UY',
  'America/Argentina/Buenos_Aires': 'AR', 'America/Buenos_Aires': 'AR', 'America/Argentina/Cordoba': 'AR',
  'America/Argentina/Mendoza': 'AR', 'America/Argentina/Salta': 'AR', 'America/Argentina/Ushuaia': 'AR',
  'America/Sao_Paulo': 'BR', 'America/Bahia': 'BR', 'America/Fortaleza': 'BR', 'America/Recife': 'BR', 'America/Belem': 'BR',
  'America/Manaus': 'BR', 'America/Cuiaba': 'BR', 'America/Campo_Grande': 'BR', 'America/Porto_Velho': 'BR',
  'America/Rio_Branco': 'BR', 'America/Maceio': 'BR', 'America/Araguaina': 'BR', 'America/Noronha': 'BR',
  // Oceania
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Brisbane': 'AU', 'Australia/Adelaide': 'AU',
  'Australia/Perth': 'AU', 'Australia/Darwin': 'AU', 'Australia/Hobart': 'AU', 'Australia/Canberra': 'AU',
  'Pacific/Auckland': 'NZ', 'Pacific/Chatham': 'NZ', 'Pacific/Fiji': 'FJ', 'Pacific/Port_Moresby': 'PG', 'Pacific/Guam': 'GU',
  'Pacific/Noumea': 'NC', 'Pacific/Tahiti': 'PF', 'Pacific/Apia': 'WS', 'Pacific/Tongatapu': 'TO',
};

const CODE = /^[A-Z]{2}$/;

/** Best guess of the player's country from this device, or null. */
export function guessCountry(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && TZ[tz]) return TZ[tz];
  } catch {
    /* very old browser */
  }
  for (const l of navigator.languages ?? [navigator.language]) {
    const region = l.split('-')[1]?.toUpperCase();
    if (region && CODE.test(region)) return region;
  }
  return null;
}

/** 🇷🇺-style flag emoji for a two-letter code. */
export function flag(code: string | null | undefined): string {
  if (!code || !CODE.test(code)) return '';
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

/** Country name in the current UI language. */
export function countryName(code: string, lang: string): string {
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
