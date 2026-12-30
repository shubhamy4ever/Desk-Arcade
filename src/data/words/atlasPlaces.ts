/**
 * Expanded deduplicated offline list of continents, countries, capitals,
 * major world cities, Indian states/UTs/cities, and common aliases
 * (lowercased for instant validation in Atlas & Atlas Bomb).
 */
export const ATLAS_PLACES: string[] = Array.from(
  new Set([
    // A
    'abu dhabi', 'accra', 'addis ababa', 'adelaide', 'afghanistan', 'africa', 'agartala', 'agra', 'ahmedabad', 'aizawl', 'ajmer', 'albania', 'algeria', 'allahabad', 'alleppey', 'almora', 'ambala', 'america', 'amsterdam', 'amritsar', 'andhra pradesh', 'angola', 'ankara', 'antarctica', 'argentina', 'armenia', 'arunachal pradesh', 'asia', 'assam', 'athens', 'atlanta', 'auckland', 'aurangabad', 'austin', 'australia', 'austria', 'ayodhya', 'azerbaijan',
    // B
    'badrinath', 'baghdad', 'bahrain', 'baku', 'bali', 'baltimore', 'bangalore', 'bangkok', 'bangladesh', 'barcelona', 'beijing', 'beirut', 'belagavi', 'belarus', 'belgium', 'belgrade', 'bengaluru', 'berlin', 'bhagalpur', 'bhopal', 'bhubaneswar', 'bhutan', 'bihar', 'bikaner', 'bilaspur', 'birmingham', 'bodh gaya', 'bogota', 'bokaro', 'bolivia', 'bombay', 'boston', 'botswana', 'brazil', 'brisbane', 'brussels', 'bucharest', 'budapest', 'buenos aires', 'bulgaria',
    // C
    'cairo', 'calcutta', 'calgary', 'cambodia', 'cameroon', 'canada', 'canberra', 'cape town', 'caracas', 'chandigarh', 'chennai', 'chhattisgarh', 'chicago', 'chikmagalur', 'chile', 'china', 'cochin', 'coimbatore', 'colombia', 'colombo', 'congo', 'coorg', 'copenhagen', 'costa rica', 'croatia', 'cuba', 'cyprus', 'czechia',
    // D
    'dallas', 'dalhousie', 'damascus', 'darbhanga', 'darjeeling', 'dehradun', 'delhi', 'denmark', 'denver', 'deoghar', 'detroit', 'dhaka', 'dhanbad', 'dharamshala', 'dharwad', 'dibrugarh', 'dispur', 'doha', 'dubai', 'dublin', 'durban', 'dwarka',
    // E
    'ecuador', 'edinburgh', 'egypt', 'el salvador', 'england', 'erode', 'estonia', 'ethiopia', 'europe',
    // F
    'faridabad', 'fiji', 'finland', 'florence', 'florida', 'france', 'frankfurt',
    // G
    'gabon', 'gandhinagar', 'gangtok', 'gaya', 'geneva', 'georgia', 'germany', 'ghana', 'ghaziabad', 'gibraltar', 'glasgow', 'goa', 'greece', 'greenland', 'guatemala', 'gujarat', 'gulmarg', 'guntur', 'gurugram', 'gurgaon', 'guwahati', 'gwalior',
    // H
    'haiti', 'haldwani', 'hamburg', 'hampi', 'hanoi', 'harare', 'haridwar', 'haryana', 'havana', 'helsinki', 'himachal pradesh', 'hisar', 'honduras', 'hong kong', 'houston', 'hubli', 'hungary', 'hyderabad',
    // I
    'iceland', 'imphal', 'india', 'indonesia', 'indore', 'iran', 'iraq', 'ireland', 'islamabad', 'israel', 'istanbul', 'itanagar', 'italy',
    // J
    'jabalpur', 'jaipur', 'jaisalmer', 'jakarta', 'jalandhar', 'jamaica', 'jammu', 'jamshedpur', 'japan', 'jhansi', 'jharkhand', 'jodhpur', 'johannesburg', 'jordan',
    // K
    'kabul', 'kanpur', 'kannur', 'kanyakumari', 'karachi', 'kargil', 'karnal', 'karnataka', 'kashmir', 'kasol', 'kathmandu', 'kazakhstan', 'kaziranga', 'kedarnath', 'kenya', 'kerala', 'khajuraho', 'kochi', 'kohima', 'kolhapur', 'kolkata', 'kollam', 'korea', 'kota', 'kozhikode', 'kuala lumpur', 'kullu', 'kurukshetra', 'kuwait', 'kyiv', 'kyoto',
    // L
    'ladakh', 'lagos', 'lahore', 'laos', 'las vegas', 'latvia', 'lebanon', 'leh', 'libya', 'lima', 'lisbon', 'lithuania', 'london', 'lonavala', 'los angeles', 'lucknow', 'ludhiana', 'luxembourg', 'lyon',
    // M
    'madagascar', 'madhya pradesh', 'madras', 'madrid', 'madurai', 'mahabaleshwar', 'maharashtra', 'malaysia', 'maldives', 'mali', 'malta', 'manali', 'manchester', 'mangalore', 'mangaluru', 'manila', 'manipur', 'margao', 'mathura', 'mauritius', 'mecca', 'meghalaya', 'melbourne', 'mexico', 'miami', 'milan', 'mizoram', 'monaco', 'mongolia', 'montreal', 'morocco', 'moscow', 'mount abu', 'mumbai', 'munich', 'munnar', 'mussoorie', 'muzaffarpur', 'myanmar', 'mysore', 'mysuru',
    // N
    'nagaland', 'nagpur', 'nainital', 'nairobi', 'namibia', 'nashik', 'nepal', 'netherlands', 'new delhi', 'new york', 'new zealand', 'nicaragua', 'nigeria', 'noida', 'north america', 'north korea', 'norway',
    // O
    'oceania', 'odisha', 'oman', 'ooty', 'orchha', 'osaka', 'oslo', 'ottawa', 'oxford',
    // P
    'pahalgam', 'pakistan', 'palakkad', 'panaji', 'panama', 'panipat', 'paris', 'patiala', 'patna', 'perth', 'peru', 'philippines', 'phoenix', 'pittsburgh', 'poland', 'pondicherry', 'poona', 'portugal', 'prague', 'prayagraj', 'pretoria', 'puducherry', 'pune', 'punjab', 'pushkar',
    // Q
    'qatar', 'quebec', 'queensland', 'quito',
    // R
    'raipur', 'rajasthan', 'rajkot', 'rameswaram', 'ranchi', 'ratlam', 'reykjavik', 'rio de janeiro', 'rishikesh', 'riyadh', 'rohtak', 'romania', 'rome', 'russia', 'rwanda',
    // S
    'salem', 'san diego', 'san francisco', 'santiago', 'saudi arabia', 'scotland', 'seattle', 'senegal', 'seoul', 'serbia', 'shanghai', 'shillong', 'shimla', 'sikkim', 'silchar', 'singapore', 'slovakia', 'slovenia', 'sofia', 'solapur', 'somalia', 'somnath', 'sonipat', 'south africa', 'south america', 'south korea', 'spain', 'spiti', 'sri lanka', 'srinagar', 'stockholm', 'sudan', 'surat', 'sweden', 'switzerland', 'sydney', 'syria',
    // T
    'taipei', 'taiwan', 'tamil nadu', 'tanzania', 'tawang', 'tehran', 'telangana', 'texas', 'thailand', 'thiruvananthapuram', 'thrissur', 'tibet', 'tirupati', 'tokyo', 'toronto', 'tripura', 'trivandrum', 'tunisia', 'turkey',
    // U
    'uae', 'udaipur', 'udupi', 'uganda', 'ujjain', 'uk', 'ukraine', 'united arab emirates', 'united kingdom', 'united states', 'uruguay', 'usa', 'uttar pradesh', 'uttarakhand', 'uzbekistan',
    // V
    'vadodara', 'valencia', 'vancouver', 'varanasi', 'vasco', 'vatican', 'venezuela', 'venice', 'vienna', 'vietnam', 'vijayawada', 'visakhapatnam', 'vizag', 'vrindavan',
    // W
    'wales', 'warangal', 'warsaw', 'washington', 'wayanad', 'wellington', 'west bengal',
    // X
    'xian', 'xiamen',
    // Y
    'yemen', 'yokohama', 'york',
    // Z
    'zagreb', 'zambia', 'zanzibar', 'zimbabwe', 'zurich',
  ])
);

export const ATLAS_PLACE_SET = new Set(ATLAS_PLACES);
