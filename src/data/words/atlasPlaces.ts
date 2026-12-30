/**
 * Compact deduplicated offline list of countries, capitals, major world cities,
 * and Indian states/cities (lowercased for instant validation in Atlas & Atlas Bomb).
 */
export const ATLAS_PLACES: string[] = Array.from(
  new Set([
    // A
    'afghanistan', 'agra', 'ahmedabad', 'algeria', 'amsterdam', 'andhra pradesh', 'argentina', 'assam', 'athens', 'australia', 'austria',
    // B
    'bangkok', 'bangladesh', 'barcelona', 'beijing', 'belgium', 'bengaluru', 'berlin', 'bhopal', 'bihar', 'brazil', 'budapest',
    // C
    'cairo', 'canada', 'chandigarh', 'chennai', 'chicago', 'chile', 'china', 'coimbatore', 'colombia', 'copenhagen', 'cuba',
    // D
    'dallas', 'dehradun', 'delhi', 'denmark', 'dhaka', 'doha', 'dubai', 'dublin', 'durban',
    // E
    'edinburgh', 'egypt', 'england', 'erode', 'estonia', 'ethiopia', 'europe',
    // F
    'fiji', 'finland', 'florence', 'france', 'frankfurt',
    // G
    'gandhinagar', 'geneva', 'georgia', 'germany', 'ghana', 'goa', 'greece', 'gujarat', 'gurugram', 'guwahati',
    // H
    'hamburg', 'hanoi', 'haryana', 'havana', 'helsinki', 'himachal pradesh', 'hong kong', 'houston', 'hungary', 'hyderabad',
    // I
    'iceland', 'india', 'indonesia', 'indore', 'iran', 'iraq', 'ireland', 'israel', 'istanbul', 'italy',
    // J
    'jaipur', 'jakarta', 'jamaica', 'jamshedpur', 'japan', 'jharkhand', 'jodhpur', 'jordan',
    // K
    'kabul', 'kanpur', 'karnataka', 'kashmir', 'kazakhstan', 'kenya', 'kerala', 'kochi', 'kolkata', 'korea', 'kuwait',
    // L
    'ladakh', 'lahore', 'laos', 'las vegas', 'lebanon', 'lisbon', 'london', 'los angeles', 'lucknow', 'ludhiana',
    // M
    'madhya pradesh', 'madrid', 'madurai', 'maharashtra', 'malaysia', 'maldives', 'manchester', 'manila', 'melbourne', 'mexico', 'miami', 'milan', 'monaco', 'mongolia', 'morocco', 'moscow', 'mumbai', 'munich', 'mysuru',
    // N
    'nagpur', 'nairobi', 'nashik', 'nepal', 'netherlands', 'new york', 'new zealand', 'nigeria', 'noida', 'norway',
    // O
    'odisha', 'oman', 'osaka', 'oslo', 'ottawa', 'oxford',
    // P
    'pakistan', 'paris', 'patna', 'peru', 'philippines', 'poland', 'portugal', 'prague', 'pune', 'punjab',
    // Q
    'qatar', 'quebec', 'queensland', 'quito',
    // R
    'rajasthan', 'ranchi', 'riyadh', 'romania', 'rome', 'russia',
    // S
    'san francisco', 'santiago', 'saudi arabia', 'scotland', 'seattle', 'seoul', 'shanghai', 'shimla', 'sikkim', 'singapore', 'spain', 'sri lanka', 'stockholm', 'surat', 'sweden', 'switzerland', 'sydney',
    // T
    'taiwan', 'tamil nadu', 'telangana', 'thailand', 'thiruvananthapuram', 'tokyo', 'toronto', 'turkey',
    // U
    'udaipur', 'uganda', 'ukraine', 'united kingdom', 'united states', 'uttar pradesh', 'uttarakhand',
    // V
    'vadodara', 'valencia', 'vancouver', 'varanasi', 'venice', 'vienna', 'vietnam', 'visakhapatnam',
    // W
    'wales', 'warsaw', 'washington', 'wellington',
    // Y
    'yemen', 'yokohama', 'york',
    // Z
    'zambia', 'zimbabwe', 'zurich',
  ])
);

export const ATLAS_PLACE_SET = new Set(ATLAS_PLACES);

