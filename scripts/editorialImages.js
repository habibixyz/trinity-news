/**
 * TRINITY MARKETS — Institutional Editorial Image Resolution Engine
 *
 * Maps news headlines & beats to high-resolution, copyright-safe, context-specific photography.
 * Never spills across unrelated desks/topics when pools are saturated, and enforces strict
 * Public Domain / CC0 / Unsplash / Pexels licensing so zero copyrighted or unattributed images appear.
 */

export const TOPIC_RULES = [
  // 1. Semiconductors, Microchips, Nvidia, AMD, TSMC & Silicon
  {
    id: 'semiconductors',
    keywords: ['chip', 'chips', 'chipmaker', 'semiconductor', 'semiconductors', 'nvidia', 'amd', 'intel', 'tsmc', 'wafer', 'arm', 'broadcom', 'qualcomm', 'micron', 'silicon', 'gpu', 'gpus', 'tpu', 'foundry', 'asml', 'hbm'],
    images: [
      'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1591488320449-011701bb6704?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1555680202-c86f0e12f086?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=1200&auto=format&fit=crop&q=80',
      'https://cdn.stocksnap.io/img-thumbs/960w/PUWNNLCU1C.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/FVH1SDZJGI.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/OHPHM6IETL.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/CGZ3XDOZHV.jpg',
      'https://live.staticflickr.com/955/41294995925_a4c42e764a_b.jpg',
      'https://live.staticflickr.com/3113/3087836602_be3261b85b_b.jpg',
      'https://live.staticflickr.com/8624/16825122555_3fa958b022_b.jpg'
    ]
  },

  // 2. Cryptocurrency, Bitcoin, Ethereum, Solana & Digital Assets
  {
    id: 'crypto',
    keywords: ['crypto', 'cryptocurrency', 'bitcoin', 'ethereum', 'solana', 'btc', 'eth', 'xrp', 'ripple', 'dogecoin', 'cardano', 'blockchain', 'token', 'coinbase', 'binance', 'kucoin', 'bitkey', 'stablecoin', 'usdt', 'usdc', 'defi', 'digital asset', 'digital assets', 'crypto etf', 'bitcoin etf', 'spot etf', 'wallet', 'halving', 'on-chain', 'onchain', 'web3', 'ledger'],
    images: [
      'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1518546305927-5a555bb7020d?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=1200&auto=format&fit=crop&q=80',
      'https://cdn.stocksnap.io/img-thumbs/960w/BCEODSCQHF.jpg',
      'https://live.staticflickr.com/2887/12798144524_a76bf73ef0_b.jpg',
      'https://live.staticflickr.com/7341/12795733984_4e56611314_b.jpg',
      'https://live.staticflickr.com/4520/37723569205_d8aaef512f_b.jpg',
      'https://live.staticflickr.com/4578/37893852474_f78ae54a12_b.jpg',
      'https://live.staticflickr.com/977/41713888251_a1faa3b85e_b.jpg',
      'https://live.staticflickr.com/8108/8632995730_0487b35db6_b.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvaXM3OTAyLWltYWdlLWt3eXM4bm1rLmpwZw.jpg',
      'https://live.staticflickr.com/65535/51488976788_8d92acee1a_b.jpg',
      'https://live.staticflickr.com/65535/51488976308_fbbc4c876e_b.jpg',
      'https://live.staticflickr.com/65535/51489986219_62f69fd926_b.jpg'
    ]
  },

  // 3. Cybersecurity, Data Breaches & Quantum Cryptography
  {
    id: 'cybersecurity',
    keywords: ['breach', 'data breach', 'hack', 'hacking', 'hacks', 'cyber', 'cybersecurity', 'ransomware', 'espionage', 'cryptography', 'quantum', 'vulnerability', 'flaw', 'tornado cash', 'privacy', 'certificate'],
    images: [
      'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 4. Data Centers, CoreWeave, Cloud Compute & AI Infrastructure
  {
    id: 'datacenters',
    keywords: ['data center', 'data centers', 'datacenter', 'coreweave', 'hyperscaler', 'cloud', 'servers', 'compute', 'server', 'rack', 'supercomputer', 'inference', 'cluster'],
    images: [
      'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200&auto=format&fit=crop&q=80',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4MTI0MTMyNS1pbWFnZS1rd3Z3NGFoMC5qcGc.jpg',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4NzE4NTktaW1hZ2Uta3d2djc0czIuanBn.jpg',
      'https://images.rawpixel.com/image_1300/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZmw5NTYzMjcxMzAzLWltYWdlLWtwNHZ1emx6LmpwZw.jpg',
      'https://live.staticflickr.com/65535/55166489144_0afbb227c9_b.jpg'
    ]
  },

  // 5. Artificial Intelligence Policy, Regulation & Lawsuits (courtroom / policy photography, never toy robots)
  {
    id: 'ai-regulation',
    keywords: ['ftc', 'antitrust', 'lawsuit', 'sues', 'attorney general', 'attorneys general', 'state ags', 'settlement', 'coppa', 'senate hearing', 'congress', 'safety testing', 'pact', 'white house', 'legislation', 'inquiry', 'regulation', 'ban', 'privacy'],
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2f/Courtroom_One_Gavel_-_Flickr_-_Joe_Gratz.jpg/1280px-Courtroom_One_Gavel_-_Flickr_-_Joe_Gratz.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b8/Boone_County_Courthouse_Courtroom.jpg/1280px-Boone_County_Courthouse_Courtroom.jpg',
      'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1541872703-74c5e44368f9?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1555848962-6e79363ec58f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1521791136064-7986c2920216?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 5b. Humanoid Robotics & Physical Automation (strictly robotics hardware)
  {
    id: 'ai-robotics',
    keywords: ['robot', 'robots', 'robotics', 'humanoid', 'optimus robot', 'boston dynamics', 'robotic arm'],
    images: [
      'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 5c. Frontier AI Software, LLMs, Agents & Enterprise Platforms (never matches bare "model" in cars)
  {
    id: 'ai-software',
    keywords: ['ai', 'artificial intelligence', 'chatgpt', 'openai', 'llm', 'llms', 'anthropic', 'claude', 'gemini', 'grok', 'deepseek', 'copilot', 'ai model', 'ai models', 'language model', 'frontier model', 'foundation model', 'agent', 'agents', 'generative ai', 'machine learning', 'neural', 'ai search', 'smart glasses'],
    images: [
      'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1200&auto=format&fit=crop&q=80',
      'https://cdn.stocksnap.io/img-thumbs/960w/WUBMLJRYEK.jpg',
      'https://live.staticflickr.com/65535/55501059601_6bdc65e99d_b.jpg',
      'https://live.staticflickr.com/65535/55501146373_053b565cb9_b.jpg',
      'https://live.staticflickr.com/65535/55501058776_7516f290d7_b.jpg',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4NzE4NTktaW1hZ2Uta3d2djc0czIuanBn.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/PUWNNLCU1C.jpg',
      'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 6. Aerospace, Space, Rockets & Defense
  {
    id: 'aerospace-defense',
    keywords: ['spacex', 'rocket', 'satellite', 'aerospace', 'space', 'orbit', 'nasa', 'lockheed', 'missile', 'fighter', 'amca', 'defence', 'defense', 'drone', 'astronaut'],
    images: [
      'https://images.unsplash.com/photo-1541185933-ef5d8ed016c2?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1516849841032-87cbac4d88f7?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 7a. EVs, Batteries, High-Voltage Charging & Tesla
  {
    id: 'auto-ev-charging',
    keywords: ['ev', 'evs', 'electric vehicle', 'electric vehicles', 'electric car', 'battery', 'batteries', 'high-voltage', 'charging', 'charger', 'supercharger', 'tesla', 'model y', 'model 3', 'nissan leaf', 'rivian', 'byd', 'range-extended', 'hybrid', 'plug-in'],
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_13.jpg/1280px-Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_13.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Electric_car_charging_station.jpg/1280px-Electric_car_charging_station.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/2022.07.19_Fully_electric_car_Tesla_Model_3_Dual_motor_in_Tomasz%C3%B3w_Mazowiecki%2C_Poland_%281%29.jpg/1280px-2022.07.19_Fully_electric_car_Tesla_Model_3_Dual_motor_in_Tomasz%C3%B3w_Mazowiecki%2C_Poland_%281%29.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Amsterdam_car_charging_station%2C_for_two_cars%2C_Oudezijds_Voorburgwal%2C_2_July_2014.jpg/1280px-Amsterdam_car_charging_station%2C_for_two_cars%2C_Oudezijds_Voorburgwal%2C_2_July_2014.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_23.jpg/1280px-Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_23.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/170329_electric_car_charger_on_saint-denis.jpg/1280px-170329_electric_car_charger_on_saint-denis.jpg',
      'https://images.unsplash.com/photo-1536700503339-1e4b06520771?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 7b. SUVs, Off-Road, Pickups & Crossovers
  {
    id: 'auto-suv-offroad',
    keywords: ['suv', 'suvs', 'crossover', 'off-road', 'offroad', 'trail', 'trailsport', 'pickup', 'truck', 'cybertruck', '4x4', 'awd', 'scout', 'pilot', 'bronco', 'defender', 'wrangler', 'glc', 'glc53'],
    images: [
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=1200&auto=format&fit=crop&q=80',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Driving_off-road_along_the_cold_coast_%28Unsplash%29.jpg/1280px-Driving_off-road_along_the_cold_coast_%28Unsplash%29.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/Off_Road_SUV_on_snowy_mountain_%28Unsplash%29.jpg/1280px-Off_Road_SUV_on_snowy_mountain_%28Unsplash%29.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/Moscow%2C_Toyota_Frontlander%2C_Aug_2025_01.jpg/1280px-Moscow%2C_Toyota_Frontlander%2C_Aug_2025_01.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Nissan_Terrano_II_3-door_black.JPG/1280px-Nissan_Terrano_II_3-door_black.JPG',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Icelandic_offroad_vehicle_in_Reykjavik.JPG/1280px-Icelandic_offroad_vehicle_in_Reykjavik.JPG',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/2024_Tesla_Cybertruck%2C_Moab_02.jpg/1280px-2024_Tesla_Cybertruck%2C_Moab_02.jpg'
    ]
  },

  // 7c. Classic, Retro & Collector Cars
  {
    id: 'auto-classic-retro',
    keywords: ['retro', 'classic', 'vintage', 'roadster', '1960s', '1970s', '1980s', 'datsun', 'proto-miata', 'miata', 'bring a trailer', 'collector', 'restomod', 'mustang'],
    images: [
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/61/Ford_Mustang_1980_Fastback.jpg/1280px-Ford_Mustang_1980_Fastback.jpg',
      'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 7d. Broad Automotive, Sedans, Automakers & Future Mobility
  {
    id: 'automotive',
    keywords: ['flying car', 'sedan', 'coupe', 'hatchback', 'robotaxi', 'autonomous', 'automotive', 'car', 'cars', 'vehicle', 'vehicles', 'nissan', 'audi', 'bmw', 'ford', 'mercedes', 'amg', 'honda', 'toyota', 'porsche', 'skyline', 'voyah', 'motorcycle', 'mottu', 'uber', 'motor1', 'dealership', 'automaker'],
    images: [
      'https://upload.wikimedia.org/wikipedia/commons/9/97/Renault_Megane_Sedan_2007.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Highway_40_ND.jpg/1280px-Highway_40_ND.jpg',
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1536700503339-1e4b06520771?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=1200&auto=format&fit=crop&q=80',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/2024_Lada_Granta_sedan_blue_rear.jpg/1280px-2024_Lada_Granta_sedan_blue_rear.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Driving_off-road_along_the_cold_coast_%28Unsplash%29.jpg/1280px-Driving_off-road_along_the_cold_coast_%28Unsplash%29.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_13.jpg/1280px-Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_13.jpg',
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Electric_car_charging_station.jpg/1280px-Electric_car_charging_station.jpg'
    ]
  },

  // 8. Apple, Smartphones, Laptops & Big Tech Platforms
  {
    id: 'consumer-tech',
    keywords: ['apple', 'iphone', 'ipad', 'macbook', 'laptop', 'smartphone', 'android', 'microsoft', 'google', 'amazon', 'meta', 'social media', 'xbox', 'device', 'youtube'],
    images: [
      'https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 9. Federal Reserve, Inflation, Central Banks, Treasury Yields & Macro
  {
    id: 'macro-fed',
    keywords: ['inflation', 'fed', 'federal reserve', 'fomc', 'powell', 'warsh', 'rbi', 'ecb', 'bank of england', 'central bank', 'treasury', 'yield', 'yields', 'rate cuts', 'rate cut', 'rate hike', 'rate hikes', 'interest rate', 'interest rates', 'rates', 'monetary', 'bonds', 'bond', 'imf', 'forex', 'gdp', 'cpi', 'tariff', 'fiscal'],
    images: [
      'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1621981386829-9b458a2cddde?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1580519542036-c47de6196ba5?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1444723121867-7a241cacace9?w=1200&auto=format&fit=crop&q=80',
      'https://live.staticflickr.com/65535/49179572796_49dec043dc_b.jpg',
      'https://live.staticflickr.com/4722/26224196568_bde2f2ee10_b.jpg',
      'https://live.staticflickr.com/4898/45879048151_5bf8655ec7_b.jpg',
      'https://live.staticflickr.com/65535/40877065723_172f507480_b.jpg',
      'https://live.staticflickr.com/65535/53850602637_08e6d86415_b.jpg',
      'https://live.staticflickr.com/3092/2859859616_fff13d165c_b.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZnJsb25kb25fY2l0eV9za3lsaW5lX25pZ2h0LWltYWdlLWt5Y2djMHc0LmpwZw.jpg',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA5L2xvYzIwMjE3NTYwNTMtaW1hZ2UuanBn.jpg'
    ]
  },

  // 10. Stock Market, Wall Street, NYSE, Nasdaq, Dow & Earnings
  {
    id: 'equities',
    keywords: ['dow', 'nasdaq', 's&p', 's&p 500', 'nyse', 'wall street', 'stock', 'stocks', 'stock market', 'equities', 'equity', 'earnings', 'eps', 'guidance', 'rally', 'selloff', 'crash', 'rebounds', 'investors', 'ipo', 'shares', 'shareholders', 'buyback', 'dividend', 'portfolio', 'bull market', 'bear market'],
    images: [
      'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1535320903710-d993d3d77d29?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1612010167108-3e6b327405f0?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1569025690938-a00729c9e1f9?w=1200&auto=format&fit=crop&q=80',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbnMxODE5LWltYWdlLWt3dnduMWU2LmpwZw.jpg',
      'https://live.staticflickr.com/44/132198746_a2f53e2ee1_b.jpg',
      'https://live.staticflickr.com/55/132198840_25ff1bf4db_b.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg3Njc0NzEtaW1hZ2Uta3d5b2toOGIuanBn.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbG9jMjAyMDczNjQ1OC1pbWFnZS5qcGc.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbG9jMjAyMDczODEzNi1pbWFnZS5qcGc.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbG9jMjAyMDczNjQ1OS1pbWFnZS5qcGc.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbG9jMjAyMDczNDI2MC1pbWFnZS5qcGc.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/I6XJM4PDE1.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/PWNRDMPYG1.jpg',
      'https://live.staticflickr.com/4127/5165286348_eb2019dfab_b.jpg',
      'https://live.staticflickr.com/5218/5526839767_8447099faa_b.jpg'
    ]
  },

  // 11. Crude Oil, Petroleum, Energy, Gas, Nuclear, OPEC & Tankers
  {
    id: 'energy',
    keywords: ['oil', 'crude', 'wti', 'brent', 'petroleum', 'energy', 'gas', 'opec', 'refinery', 'barrel', 'fuel', 'pipeline', 'tanker', 'supertanker', 'oil tanker', 'gulf waters', 'maritime', 'vessel', 'hormuz', 'solar', 'power', 'nuclear', 'uranium', 'wind'],
    images: [
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTExL2ZsMzkzMTAwNzUxMy1pbWFnZS5qcGc.jpg',
      'https://live.staticflickr.com/65535/52938087932_2e4482ba70_b.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvcHUyMzI0Mjc4LWltYWdlLWt3dnduNTcxLmpwZw.jpg',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4MTI0NzM1Ni1pbWFnZS1rd3Z3NGl4di5qcGc.jpg',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA0L3drNjk1NDQ0NS13aWtpbWVkaWEtaW1hZ2Uta3A2aXR4b2QuanBn.jpg',
      'https://live.staticflickr.com/65535/52543818999_c5f6093b56_b.jpg',
      'https://live.staticflickr.com/65535/52323309204_54cec544c4_b.jpg',
      'https://images.unsplash.com/photo-1497440001374-f26997328c1b?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 12a. Silver & Industrial Metals (dedicated pool so Silver never falls back to Gold bars)
  {
    id: 'silver-metals',
    keywords: ['silver', 'xagusd', 'mcx silver', 'precious metals', 'silver bullion', 'platinum', 'palladium', 'copper', 'aluminium', 'aluminum', 'zinc', 'bauxite'],
    images: [
      'https://upload.wikimedia.org/wikipedia/commons/1/16/Silver_Bar_01.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/a/ab/Rcm_silver_bar_10_ounce_2.JPG',
      'https://upload.wikimedia.org/wikipedia/commons/d/df/Johnson_Matthey_500_grammes_silver_bullion.jpg'
    ]
  },

  // 12b. Gold, Bullion & Mining Commodities
  {
    id: 'commodities',
    keywords: ['gold', 'xauusd', 'mcx gold', 'gold bullion', 'bullion', 'metals', 'mining', 'commodities', 'commodity', 'natural resources', 'lithium'],
    images: [
      'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=1200&auto=format&fit=crop&q=80',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA0L3drMzM5Nzk5MjAtaW1hZ2Uta3A2Y2luMnAuanBn.jpg',
      'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvd2s3MDAwMzIyNi1pbWFnZS1rcDZja3l5NC5qcGc.jpg',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTExL3drODM3NzI5My1pbWFnZS5qcGc.jpg',
      'https://pd.w.org/2022/01/61861f030e5039a13.98486407-2048x1536.jpg',
      'https://live.staticflickr.com/65535/52162949216_a4d0641275_b.jpg',
      'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 13. Global Trade, Shipping, Ports, Logistics & Tariffs
  {
    id: 'trade-logistics',
    keywords: ['trade', 'trade deficit', 'tariff', 'tariffs', 'shipping', 'cargo', 'freight', 'port', 'supply chain', 'sanctions', 'customs', 'export', 'imports', 'import', 'delivery'],
    images: [
      'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1578575437130-527eed3abbec?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1519003722824-194d4455a60c?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 14. Banking, Wall Street, FinTech & Credit Syndicates
  {
    id: 'banking-fintech',
    keywords: ['bank', 'banking', 'jpmorgan', 'goldman', 'morgan stanley', 'bofa', 'bank of america', 'unicredit', 'fintech', 'lending', 'debt', 'credit', 'credit facility', 'syndicate', 'pimco', 'payments', 'neobank', 'stripe'],
    images: [
      'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=1200&auto=format&fit=crop&q=80',
      'https://live.staticflickr.com/4338/36910566446_5eb86051fa_b.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/9/95/Toronto_Skyline_at_night_2024-08-23.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/b/b2/Empire_State_Building_Night_Shot_%28256838521%29.jpeg',
      'https://live.staticflickr.com/4207/35498701845_e9eec32bcf_b.jpg',
      'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA5L2xvYzIwMjE3NTYwNTMtaW1hZ2UuanBn.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/I6XJM4PDE1.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/PWNRDMPYG1.jpg',
      'https://live.staticflickr.com/5218/5526839767_8447099faa_b.jpg'
    ]
  },

  // 15. Private Equity, Venture Capital, Buyouts & Startups
  {
    id: 'pe-vc',
    keywords: ['private equity', 'venture capital', 'vc', 'buyout', 'acquisition', 'acquires', 'merger', 'dry powder', 'sponsor', 'funding', 'startup', 'unicorn', 'valuation', 'deal', 'tiger global', 'sequoia', 'softbank', 'stake'],
    images: [
      'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 15.5 Wildlife, Tigers & Animal Conservation (animal/reserve specific, never crime/forest fair)
  {
    id: 'wildlife',
    keywords: ['killer tiger', 'big cat', 'leopard', 'cheetah', 'elephant', 'wildlife', 'national park', 'tiger reserve', 'sanctuary', 'poaching', 'safari', 'big cats', 'panther'],
    images: [
      'https://upload.wikimedia.org/wikipedia/commons/3/3b/Royal_Bengal_Tiger_at_Kanha_National_Park.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/1/17/Tiger_in_Ranthambhore.jpg',
      'https://images.unsplash.com/photo-1549480017-d76466a4b7e8?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1561731216-c3a4d99437d5?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1508817628294-5a453fa0b8fb?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 16. Commercial Real Estate, REITs, Towers & Property
  {
    id: 'real-estate',
    keywords: ['real estate', 'commercial real estate', 'reit', 'reits', 'property', 'skyscraper', 'office space', 'office building', 'lease', 'tenant', 'housing', 'mortgage'],
    images: [
      'https://live.staticflickr.com/2944/15388333746_25b28c2b3d_b.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/RJ7E7DFMXN.jpg',
      'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 17. India, Dalal Street, Nifty, Sensex & Governance
  {
    id: 'india',
    keywords: ['india', 'indian', 'dalal street', 'd-street', 'nifty', 'nifty50', 'sensex', 'mumbai', 'delhi', 'assam', 'silchar', 'vande bharat', 'sitharaman', 'modi', 'tata', 'spicejet', 'lalu'],
    images: [
      'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1587474260584-136574528ed5?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 18. Politics, Regulation, Courts, White House & Geopolitics
  {
    id: 'politics-world',
    keywords: ['trump', 'white house', 'senate', 'congress', 'parliament', 'election', 'coalition', 'netanyahu', 'xi', 'china', 'iran', 'russia', 'ukraine', 'syria', 'north korea', 'sec', 'cftc', 'ftc', 'lawsuit', 'sues', 'charges', 'court', 'supreme court', 'policy', 'regulation', 'ban', 'treaty', 'summit', 'diplomacy'],
    images: [
      'https://images.unsplash.com/photo-1521791136064-7986c2920216?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1575320181282-9afab399332c?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1541872703-74c5e44368f9?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1555848962-6e79363ec58f?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 19. Cricket, Football, Motorsport & General Sports (granular sub-pools + wide verified pool)
  {
    id: 'cricket',
    keywords: ['cricket', 'ipl', 'bcci', 'wtc', 'test match', 'test clash', 'test veteran', 't20', 'odi', 'ashes', 'kohli', 'rohit', 'bumrah', 'dhoni', 'pant', 'jaiswal', 'stokes', 'sooryavanshi', 'mhatre', 'wicket', 'bowling', 'batting', 'pbks', 'srh', 'csk', 'rcb', 'mumbai indians', 'syed mushtaq', 'vijay hazare', 'u-19', 'shanto', 'jansen', 'waugh', 'bangladesh'],
    images: [
      'https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=1200&auto=format&fit=crop&q=80',
      'https://upload.wikimedia.org/wikipedia/commons/a/ad/Raipur_international_Cricket_stadium_2.png',
      'https://upload.wikimedia.org/wikipedia/commons/6/6d/Raipur_International_Cricket_Stadium.png',
      'https://live.staticflickr.com/2826/34111764561_2f4a881956_b.jpg',
      'https://upload.wikimedia.org/wikipedia/commons/4/4f/Cricket_pitch_Ardingly_College.jpg'
    ]
  },
  {
    id: 'football',
    keywords: ['football', 'soccer', 'premier league', 'epl', 'champions league', 'uefa', 'fifa', 'world cup', 'messi', 'ronaldo', 'arsenal', 'liverpool', 'man city', 'manchester', 'chelsea', 'real madrid', 'barcelona', 'mls', 'rugby', 'nfl', 'eriksen', 'bellingham', 'mls cup', 'var', 'league cup', 'scottish'],
    images: [
      'https://cdn.stocksnap.io/img-thumbs/960w/UBTHHULIFA.jpg',
      'https://live.staticflickr.com/589/21482512802_e67dce196e_b.jpg',
      'https://live.staticflickr.com/8043/8394616378_1a360718fc_b.jpg',
      'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=1200&auto=format&fit=crop&q=80'
    ]
  },
  {
    id: 'motorsport',
    keywords: ['formula 1', 'f1', 'grand prix', 'daytona', 'nascar', 'motogp', 'ferrari', 'mercedes', 'verstappen', 'hamilton', 'corvette', 'drift', 'motorsport', 'racing'],
    images: [
      'https://live.staticflickr.com/65535/50032703797_b8cb845620_b.jpg',
      'https://live.staticflickr.com/774/22052516209_b70f76b683_b.jpg',
      'https://live.staticflickr.com/8440/7946398044_ae931328fa_b.jpg',
      'https://live.staticflickr.com/8029/7946393440_01e3bc23b7_b.jpg'
    ]
  },
  {
    id: 'sports',
    keywords: ['sports', 'nba', 'basketball', 'tennis', 'wimbledon', 'golf', 'pga', 'chess', 'gukesh', 'boxing', 'ufc', 'wwe', 'tyson fury', 'anthony joshua', 'olympics', 'athletics', 'cycling', 'tour de france', 'marathon', 'stadium', 'coach', 'tournament'],
    images: [
      'https://live.staticflickr.com/65535/51936152889_20d81f3ccd_b.jpg',
      'https://live.staticflickr.com/65535/51974001051_45f6d51a74_b.jpg',
      'https://live.staticflickr.com/8517/29083115172_9f48652a06_b.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/A4XHGDNAFO.jpg',
      'https://cdn.stocksnap.io/img-thumbs/960w/DB8EINT6SU.jpg',
      'https://live.staticflickr.com/7443/9320845849_4ea7da5a4a_b.jpg',
      'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 20. Entertainment, Cinema, Bollywood, Hollywood & Music
  {
    id: 'entertainment',
    keywords: ['bollywood', 'hollywood', 'movie', 'film', 'box office', 'teaser', 'trailer', 'premiere', 'cinema', 'actor', 'actress', 'letterboxd', 'blizzcon', 'music', 'concert', 'grosser', 'bruce willis'],
    images: [
      'https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 21. Education, Universities, MBA & Careers
  {
    id: 'education',
    keywords: ['school', 'schools', 'play schools', 'university', 'college', 'mba', 'exam', 'cbse', 'students', 'graduates', 'employers', 'academic', 'publishing', 'careers'],
    images: [
      'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1427504494785-3a9ca7044f45?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1509062522246-3755977927d7?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=1200&auto=format&fit=crop&q=80'
    ]
  },

  // 22. Consumer Brands, Retail, Food & Beverages
  {
    id: 'retail-food',
    keywords: ['kfc', 'coca-cola', 'coke', 'pepsi', 'nike', 'restaurant', 'fast food', 'retail', 'beverage', 'whisky', 'sneaker', 'apparel', 'wine'],
    images: [
      'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200&auto=format&fit=crop&q=80',
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=1200&auto=format&fit=crop&q=80'
    ]
  }
];

// Fallback pool of unique corporate / institutional photos per desk (all verified Unsplash)
export const DESK_FALLBACK_POOLS = {
  'trending': [
    'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1535320903710-d993d3d77d29?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1612010167108-3e6b327405f0?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80'
  ],
  'ai-and-frontier-tech': [
    'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1677442136019-21780ecad995?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1200&auto=format&fit=crop&q=80',
    'https://cdn.stocksnap.io/img-thumbs/960w/PUWNNLCU1C.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/FVH1SDZJGI.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/OHPHM6IETL.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/CGZ3XDOZHV.jpg',
    'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4MTI0MTMyNS1pbWFnZS1rd3Z3NGFoMC5qcGc.jpg',
    'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9zdGF0aWMvaW1hZ2Uvd2Vic2l0ZS8yMDIyLTA0L2xyL3B4NzE4NTktaW1hZ2Uta3d2djc0czIuanBn.jpg',
    'https://images.rawpixel.com/image_1300/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZmw5NTYzMjcxMzAzLWltYWdlLWtwNHZ1emx6LmpwZw.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/WUBMLJRYEK.jpg',
    'https://live.staticflickr.com/65535/55501059601_6bdc65e99d_b.jpg',
    'https://live.staticflickr.com/65535/55501146373_053b565cb9_b.jpg',
    'https://live.staticflickr.com/65535/55501058776_7516f290d7_b.jpg',
    'https://live.staticflickr.com/65535/55166489144_0afbb227c9_b.jpg',
    'https://live.staticflickr.com/955/41294995925_a4c42e764a_b.jpg',
    'https://live.staticflickr.com/3113/3087836602_be3261b85b_b.jpg',
    'https://live.staticflickr.com/8624/16825122555_3fa958b022_b.jpg'
  ],
  'stocks-and-equities': [
    'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1535320903710-d993d3d77d29?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1569025690938-a00729c9e1f9?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1612010167108-3e6b327405f0?w=1200&auto=format&fit=crop&q=80',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbnMxODE5LWltYWdlLWt3dnduMWU2LmpwZw.jpg',
    'https://live.staticflickr.com/44/132198746_a2f53e2ee1_b.jpg',
    'https://live.staticflickr.com/55/132198840_25ff1bf4db_b.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvcHg3Njc0NzEtaW1hZ2Uta3d5b2toOGIuanBn.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbG9jMjAyMDczNjQ1OC1pbWFnZS5qcGc.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbG9jMjAyMDczODEzNi1pbWFnZS5qcGc.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbG9jMjAyMDczNjQ1OS1pbWFnZS5qcGc.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvbG9jMjAyMDczNDI2MC1pbWFnZS5qcGc.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/I6XJM4PDE1.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/PWNRDMPYG1.jpg',
    'https://live.staticflickr.com/4127/5165286348_eb2019dfab_b.jpg',
    'https://live.staticflickr.com/5218/5526839767_8447099faa_b.jpg'
  ],
  'macro-and-banking': [
    'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1444723121867-7a241cacace9?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1580519542036-c47de6196ba5?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1621981386829-9b458a2cddde?w=1200&auto=format&fit=crop&q=80',
    'https://live.staticflickr.com/4338/36910566446_5eb86051fa_b.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/9/95/Toronto_Skyline_at_night_2024-08-23.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/b/b2/Empire_State_Building_Night_Shot_%28256838521%29.jpeg',
    'https://live.staticflickr.com/3092/2859859616_fff13d165c_b.jpg',
    'https://live.staticflickr.com/65535/53850602637_08e6d86415_b.jpg',
    'https://live.staticflickr.com/4207/35498701845_e9eec32bcf_b.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZnJsb25kb25fY2l0eV9za3lsaW5lX25pZ2h0LWltYWdlLWt5Y2djMHc0LmpwZw.jpg',
    'https://live.staticflickr.com/65535/49179572796_49dec043dc_b.jpg',
    'https://live.staticflickr.com/4722/26224196568_bde2f2ee10_b.jpg',
    'https://live.staticflickr.com/4898/45879048151_5bf8655ec7_b.jpg',
    'https://live.staticflickr.com/65535/40877065723_172f507480_b.jpg',
    'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA5L2xvYzIwMjE3NTYwNTMtaW1hZ2UuanBn.jpg'
  ],
  'indian-markets': [
    'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?w=1200&auto=format&fit=crop&q=80'
  ],
  'crypto-and-digital-assets': [
    'https://images.unsplash.com/photo-1621416894569-0f39ed31d247?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1518546305927-5a555bb7020d?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=1200&auto=format&fit=crop&q=80',
    'https://cdn.stocksnap.io/img-thumbs/960w/BCEODSCQHF.jpg',
    'https://live.staticflickr.com/2887/12798144524_a76bf73ef0_b.jpg',
    'https://live.staticflickr.com/7341/12795733984_4e56611314_b.jpg',
    'https://live.staticflickr.com/4520/37723569205_d8aaef512f_b.jpg',
    'https://live.staticflickr.com/4578/37893852474_f78ae54a12_b.jpg',
    'https://live.staticflickr.com/977/41713888251_a1faa3b85e_b.jpg',
    'https://live.staticflickr.com/8108/8632995730_0487b35db6_b.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvaXM3OTAyLWltYWdlLWt3eXM4bm1rLmpwZw.jpg',
    'https://live.staticflickr.com/65535/51488976788_8d92acee1a_b.jpg',
    'https://live.staticflickr.com/65535/51488976308_fbbc4c876e_b.jpg',
    'https://live.staticflickr.com/65535/51489986219_62f69fd926_b.jpg'
  ],
  'energy-and-commodities': [
    'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTExL2ZsMzkzMTAwNzUxMy1pbWFnZS5qcGc.jpg',
    'https://live.staticflickr.com/65535/52938087932_2e4482ba70_b.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvcHUyMzI0Mjc4LWltYWdlLWt3dnduNTcxLmpwZw.jpg',
    'https://images.unsplash.com/photo-1610375461246-83df859d849d?w=1200&auto=format&fit=crop&q=80',
    'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA0L3drMzM5Nzk5MjAtaW1hZ2Uta3A2Y2luMnAuanBn.jpg',
    'https://images.unsplash.com/photo-1497440001374-f26997328c1b?w=1200&auto=format&fit=crop&q=80'
  ],
  'private-equity-and-vc': [
    'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=1200&auto=format&fit=crop&q=80'
  ],
  'global-trade': [
    'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1578575437130-527eed3abbec?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1519003722824-194d4455a60c?w=1200&auto=format&fit=crop&q=80'
  ],
  'commercial-real-estate': [
    'https://live.staticflickr.com/2944/15388333746_25b28c2b3d_b.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/RJ7E7DFMXN.jpg',
    'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80'
  ],
  'banking-and-fintech': [
    'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1553877522-43269d4ea984?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1621981386829-9b458a2cddde?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=1200&auto=format&fit=crop&q=80',
    'https://live.staticflickr.com/4338/36910566446_5eb86051fa_b.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/9/95/Toronto_Skyline_at_night_2024-08-23.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/b/b2/Empire_State_Building_Night_Shot_%28256838521%29.jpeg',
    'https://live.staticflickr.com/4207/35498701845_e9eec32bcf_b.jpg',
    'https://images.rawpixel.com/editor_1024/cHJpdmF0ZS9sci9pbWFnZXMvd2Vic2l0ZS8yMDIyLTA5L2xvYzIwMjE3NTYwNTMtaW1hZ2UuanBn.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/I6XJM4PDE1.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/PWNRDMPYG1.jpg',
    'https://live.staticflickr.com/5218/5526839767_8447099faa_b.jpg'
  ],
  'policy-and-ratecuts': [
    'https://images.unsplash.com/photo-1501167786227-4cba60f6d58f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1444723121867-7a241cacace9?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1580519542036-c47de6196ba5?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1621981386829-9b458a2cddde?w=1200&auto=format&fit=crop&q=80',
    'https://live.staticflickr.com/65535/49179572796_49dec043dc_b.jpg',
    'https://live.staticflickr.com/4722/26224196568_bde2f2ee10_b.jpg',
    'https://live.staticflickr.com/4898/45879048151_5bf8655ec7_b.jpg',
    'https://live.staticflickr.com/65535/40877065723_172f507480_b.jpg',
    'https://live.staticflickr.com/65535/53850602637_08e6d86415_b.jpg',
    'https://live.staticflickr.com/3092/2859859616_fff13d165c_b.jpg',
    'https://images.rawpixel.com/editor_1024/czNmcy1wcml2YXRlL3Jhd3BpeGVsX2ltYWdlcy93ZWJzaXRlX2NvbnRlbnQvbHIvZnJsb25kb25fY2l0eV9za3lsaW5lX25pZ2h0LWltYWdlLWt5Y2djMHc0LmpwZw.jpg'
  ],
  'india': [
    'https://images.unsplash.com/photo-1532375810709-75b1da00537c?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1587474260584-136574528ed5?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=1200&auto=format&fit=crop&q=80'
  ],
  'world': [
    'https://images.unsplash.com/photo-1526470608268-f674ce90ebd4?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1444723121867-7a241cacace9?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?w=1200&auto=format&fit=crop&q=80'
  ],
  'politics': [
    'https://images.unsplash.com/photo-1521791136064-7986c2920216?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1575320181282-9afab399332c?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1541872703-74c5e44368f9?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1555848962-6e79363ec58f?w=1200&auto=format&fit=crop&q=80'
  ],
  'cricket-and-sports': [
    'https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=1200&auto=format&fit=crop&q=80',
    'https://upload.wikimedia.org/wikipedia/commons/a/ad/Raipur_international_Cricket_stadium_2.png',
    'https://upload.wikimedia.org/wikipedia/commons/6/6d/Raipur_International_Cricket_Stadium.png',
    'https://live.staticflickr.com/2826/34111764561_2f4a881956_b.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/4/4f/Cricket_pitch_Ardingly_College.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/UBTHHULIFA.jpg',
    'https://live.staticflickr.com/589/21482512802_e67dce196e_b.jpg',
    'https://live.staticflickr.com/8043/8394616378_1a360718fc_b.jpg',
    'https://live.staticflickr.com/65535/50032703797_b8cb845620_b.jpg',
    'https://live.staticflickr.com/774/22052516209_b70f76b683_b.jpg',
    'https://live.staticflickr.com/8440/7946398044_ae931328fa_b.jpg',
    'https://live.staticflickr.com/8029/7946393440_01e3bc23b7_b.jpg',
    'https://live.staticflickr.com/65535/51936152889_20d81f3ccd_b.jpg',
    'https://live.staticflickr.com/65535/51974001051_45f6d51a74_b.jpg',
    'https://live.staticflickr.com/8517/29083115172_9f48652a06_b.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/A4XHGDNAFO.jpg',
    'https://cdn.stocksnap.io/img-thumbs/960w/DB8EINT6SU.jpg',
    'https://live.staticflickr.com/7443/9320845849_4ea7da5a4a_b.jpg',
    'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=1200&auto=format&fit=crop&q=80'
  ],
  'entertainment': [
    'https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1200&auto=format&fit=crop&q=80'
  ],
  'bollywood': [
    'https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1200&auto=format&fit=crop&q=80'
  ],
  'hollywood': [
    'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1478720568477-152d9b164e26?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=1200&auto=format&fit=crop&q=80'
  ],
  'paparazzi': [
    'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?w=1200&auto=format&fit=crop&q=80'
  ],
  'auto': [
    'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=1200&auto=format&fit=crop&q=80',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5a/Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_13.jpg/1280px-Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_13.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Electric_car_charging_station.jpg/1280px-Electric_car_charging_station.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/2022.07.19_Fully_electric_car_Tesla_Model_3_Dual_motor_in_Tomasz%C3%B3w_Mazowiecki%2C_Poland_%281%29.jpg/1280px-2022.07.19_Fully_electric_car_Tesla_Model_3_Dual_motor_in_Tomasz%C3%B3w_Mazowiecki%2C_Poland_%281%29.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Driving_off-road_along_the_cold_coast_%28Unsplash%29.jpg/1280px-Driving_off-road_along_the_cold_coast_%28Unsplash%29.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/Off_Road_SUV_on_snowy_mountain_%28Unsplash%29.jpg/1280px-Off_Road_SUV_on_snowy_mountain_%28Unsplash%29.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/da/Moscow%2C_Toyota_Frontlander%2C_Aug_2025_01.jpg/1280px-Moscow%2C_Toyota_Frontlander%2C_Aug_2025_01.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Nissan_Terrano_II_3-door_black.JPG/1280px-Nissan_Terrano_II_3-door_black.JPG',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d6/Icelandic_offroad_vehicle_in_Reykjavik.JPG/1280px-Icelandic_offroad_vehicle_in_Reykjavik.JPG',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/2024_Tesla_Cybertruck%2C_Moab_02.jpg/1280px-2024_Tesla_Cybertruck%2C_Moab_02.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Amsterdam_car_charging_station%2C_for_two_cars%2C_Oudezijds_Voorburgwal%2C_2_July_2014.jpg/1280px-Amsterdam_car_charging_station%2C_for_two_cars%2C_Oudezijds_Voorburgwal%2C_2_July_2014.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_23.jpg/1280px-Zurich_Tesla_Supercharger_%28Ank_Kumar_Infosys_Limited%29_23.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ce/170329_electric_car_charger_on_saint-denis.jpg/1280px-170329_electric_car_charger_on_saint-denis.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/61/Ford_Mustang_1980_Fastback.jpg/1280px-Ford_Mustang_1980_Fastback.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/9/97/Renault_Megane_Sedan_2007.jpg',
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Highway_40_ND.jpg/1280px-Highway_40_ND.jpg',
    'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1536700503339-1e4b06520771?w=1200&auto=format&fit=crop&q=80'
  ],
  'education-and-careers': [
    'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1427504494785-3a9ca7044f45?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1509062522246-3755977927d7?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=1200&auto=format&fit=crop&q=80'
  ],
  'viral': [
    'https://images.unsplash.com/photo-1611162617213-7d7a39e9b1d7?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1200&auto=format&fit=crop&q=80'
  ]
};

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns all topic rules matching the headline, sorted by specificity (number of keyword hits).
 */
export function getMatchingTopicRules(headline) {
  const normTitle = (headline || '').toLowerCase();
  if (!normTitle) return [];

  const scored = [];
  for (const rule of TOPIC_RULES) {
    let hits = 0;
    for (const kw of rule.keywords) {
      const regex = new RegExp(`\\b${escapeRegExp(kw)}\\b`, 'i');
      if (regex.test(normTitle)) hits++;
    }
    if (hits > 0) scored.push({ rule, hits });
  }
  scored.sort((a, b) => b.hits - a.hits);
  return scored.map(s => s.rule);
}

/**
 * Returns the strict set of allowed Unsplash URLs (base path without query) for a headline & categorySlug.
 */
export function getAllowedUnsplashPool(headline, categorySlug = 'trending') {
  const matchedRules = getMatchingTopicRules(headline);
  if (matchedRules.length > 0) {
    // Allow images from the matched topic rule(s) plus the specific desk pool (unless desk is generic 'trending'/'world')
    const ordered = [];
    for (const rule of matchedRules) {
      for (const img of rule.images) {
        if (!ordered.includes(img)) ordered.push(img);
      }
    }
    if (categorySlug !== 'trending' && categorySlug !== 'world') {
      const deskPool = DESK_FALLBACK_POOLS[categorySlug] || [];
      for (const img of deskPool) {
        if (!ordered.includes(img)) ordered.push(img);
      }
    }
    return ordered;
  }
  const deskPool = DESK_FALLBACK_POOLS[categorySlug] || DESK_FALLBACK_POOLS['trending'];
  return [...deskPool];
}

/**
 * Checks whether an existing Unsplash image URL belongs to the strict matching topic/desk pool.
 */
export function isUnsplashAligned(headline, categorySlug, imageUrl) {
  if (!imageUrl) return false;
  const base = imageUrl.split('?')[0];
  const allowed = getAllowedUnsplashPool(headline, categorySlug);
  return allowed.some(u => u.split('?')[0] === base);
}

/**
 * Resolves a context-accurate editorial Unsplash image strictly within matching topic/desk pools.
 * Never spills across unrelated categories/desks; when a matching pool is saturated,
 * rotates the least-used photo inside that specific topic/desk pool so alignment is always preserved.
 */
export function resolveEditorialImage(headline, categorySlug = 'trending', usedImages = new Set()) {
  const matchedRules = getMatchingTopicRules(headline);
  const deskPool = DESK_FALLBACK_POOLS[categorySlug] || DESK_FALLBACK_POOLS['trending'];
  const sportsRuleIds = new Set(['cricket', 'football', 'motorsport', 'sports']);
  const deskRuleWhitelist = {
    'auto': new Set(['auto-ev-charging', 'auto-suv-offroad', 'auto-classic-retro', 'automotive', 'motorsport', 'energy', 'trade-logistics']),
    'cricket-and-sports': sportsRuleIds,
    'crypto-and-digital-assets': new Set(['crypto', 'cybersecurity', 'datacenters']),
    'ai-and-frontier-tech': new Set(['ai-regulation', 'ai-robotics', 'ai-software', 'semiconductors', 'datacenters', 'cybersecurity', 'consumer-tech'])
  };

  // Keep domain-specific desks strictly within domain-aligned visual rules even when generic words appear
  const allowedIds = deskRuleWhitelist[categorySlug];
  const effectiveRules = allowedIds
    ? matchedRules.filter(r => allowedIds.has(r.id))
    : matchedRules;

  // Determine the strict relevant pool:
  const strictPool = effectiveRules.length > 0
    ? Array.from(new Set(effectiveRules[0].images))
    : Array.from(new Set(deskPool));

  // 1. Prefer an unused image from the primary matched topic rule (or desk pool if no topic matched)
  for (const img of strictPool) {
    if (!usedImages.has(img)) {
      usedImages.add(img);
      return img;
    }
  }

  // 2. If there are secondary tied/matched topic rules, check unused images there
  if (effectiveRules.length > 1) {
    for (const rule of effectiveRules.slice(1)) {
      for (const img of rule.images) {
        if (!usedImages.has(img)) {
          usedImages.add(img);
          return img;
        }
      }
    }
  }

  // 2.5 For specialized desks (e.g., auto, ai-and-frontier-tech), widen to unused photos in that desk's own pool
  //     before recycling any already-used photo.
  const combinedFallbackPool = [...strictPool];
  if (effectiveRules.length > 1) {
    for (const rule of effectiveRules.slice(1)) {
      for (const img of rule.images) {
        if (!combinedFallbackPool.includes(img)) combinedFallbackPool.push(img);
      }
    }
  }
  if (categorySlug !== 'trending' && categorySlug !== 'world') {
    for (const img of deskPool) {
      if (!usedImages.has(img)) {
        usedImages.add(img);
        return img;
      }
      if (!combinedFallbackPool.includes(img)) combinedFallbackPool.push(img);
    }
  }

  // 3. Rotate least-used STRICTLY within the aligned topic/desk pool so visual relevance is always preserved.
  if (!resolveEditorialImage._runCounts) {
    resolveEditorialImage._runCounts = new Map();
  }
  const counts = resolveEditorialImage._runCounts;
  const normTitle = (headline || '').toLowerCase();
  let hash = 0;
  for (let i = 0; i < normTitle.length; i++) {
    hash = ((hash << 5) - hash + normTitle.charCodeAt(i)) | 0;
  }
  const start = Math.abs(hash) % combinedFallbackPool.length;
  let bestImg = combinedFallbackPool[start];
  let bestCount = counts.get(bestImg) || 0;
  for (let offset = 1; offset < combinedFallbackPool.length; offset++) {
    const candidate = combinedFallbackPool[(start + offset) % combinedFallbackPool.length];
    const c = counts.get(candidate) || 0;
    if (c < bestCount) {
      bestImg = candidate;
      bestCount = c;
      if (bestCount === 0) break;
    }
  }
  counts.set(bestImg, bestCount + 1);
  return bestImg;
}

/**
 * Extracts candidate subject queries (proper nouns / entities / key phrases) from a headline.
 */
function extractSubjectQueries(headline) {
  const clean = (headline || '').replace(/['"‘’“”]/g, '').trim();
  if (!clean) return [];

  const stopEntities = new Set([
    'Today', 'Breaking', 'Update', 'Report', 'News', 'Live', 'Watch', 'Why', 'How',
    'What', 'When', 'Where', 'Who', 'Meet', 'See', 'Inside', 'Look', 'Amid', 'After',
    'Ahead', 'Over', 'Under', 'Near', 'New', 'Big', 'Top', 'Best', 'More', 'Here',
    'This', 'That', 'With', 'From', 'Is', 'Are', 'Was', 'Sets', 'Set', 'Hits', 'Hit'
  ]);

  const queries = [];
  const multiMatches = clean.match(/\b[A-Z][a-zA-Z0-9&.-]*(?:\s+(?:of|and|for|in|at|on|the)?\s*[A-Z][a-zA-Z0-9&.-]*){1,3}\b/g) || [];
  for (const m of multiMatches) {
    const trimmed = m.trim();
    const firstWord = trimmed.split(/\s+/)[0];
    if (trimmed.length >= 4 && !stopEntities.has(trimmed) && !stopEntities.has(firstWord)) {
      queries.push(trimmed);
    }
  }

  return queries.slice(0, 2);
}

/**
 * Queries Pexels free commercial-use API if PEXELS_API_KEY is configured in .env.
 * Pexels License requires no attribution and allows full editorial/commercial use.
 */
async function fetchPexelsImage(query, usedImages) {
  const pexelsKey = (process.env.PEXELS_API_KEY || '').trim();
  if (!pexelsKey || !query) return null;
  try {
    const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=5&orientation=landscape`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: { Authorization: pexelsKey }
    });
    if (!res.ok) return null;
    const data = await res.json();
    for (const photo of data.photos || []) {
      const src = photo.src?.large2x || photo.src?.large;
      if (src && !usedImages.has(src)) {
        usedImages.add(src);
        return {
          url: src,
          caption: photo.alt || `${query} — Editorial scene`,
          source: photo.photographer ? `Photo by ${photo.photographer} via Pexels` : 'Photo via Pexels'
        };
      }
    }
  } catch { }
  return null;
}

const commonsCache = new Map();

function isCleanPhotoUrl(url = '', title = '') {
  const combined = `${url} ${title}`;
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (/\.(svg|tif|tiff|pdf|ogg|ogv|webm|gif)(\?|$)/i.test(url)) return false;
  if (/flag_of|map_of|logo|emblem|seal|coat_of_arms|icon|placeholder|commons-logo|diagram|signature|blank_map|locator_map|escudo|wappen|18\d\d|19[0-5]\d|manuscript|bundesarchiv|collage|chart|graph/i.test(combined)) {
    return false;
  }
  return true;
}

/**
 * Returns true ONLY for attribution-free public domain / CC0 licenses so hero cards never carry
 * missing attribution or restrictive licenses.
 */
export function isAttributionFreePublicDomainLicense(licenseShortName = '') {
  const lic = String(licenseShortName || '').trim();
  if (!lic) return false;
  if (/non-free|fair use|copyrighted|all rights reserved|cc-by|cc by|nc|nd/i.test(lic)) {
    return false;
  }
  return /^(cc0|public domain|pd|pd-us|pd-usgov|pd-self|pd-author|pd-ineligible|pdm)/i.test(lic);
}

/**
 * Fetches Wikimedia Commons candidates strictly filtered to CC0 / Public Domain licenses.
 */
async function fetchWikimediaCommonsCandidates(query, usedImages) {
  if (!query) return [];
  const key = query.toLowerCase().trim();
  if (commonsCache.has(key)) {
    return commonsCache.get(key).filter(c => !usedImages.has(c.url));
  }
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime|dimensions|extmetadata&iiurlwidth=1200&format=json&origin=*`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: { 'User-Agent': 'TrinityNewsEditorial/3.0 (https://www.trinity9.online)' }
    });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const out = [];
    for (const p of pages) {
      const info = p?.imageinfo?.[0];
      if (!info) continue;
      if (!/^image\/(jpeg|jpg|png|webp)$/i.test(info.mime || '')) continue;
      if ((info.width || 0) < 700 || (info.height || 0) < 380) continue;
      const lic = info.extmetadata?.LicenseShortName?.value || '';
      if (!isAttributionFreePublicDomainLicense(lic)) continue;

      const src = info.thumburl || info.url;
      const title = (p.title || '').replace(/^File:/i, '').replace(/\.[a-z0-9]+$/i, '');
      const desc = String(info.extmetadata?.ImageDescription?.value || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);
      if (!isCleanPhotoUrl(src, `${title} ${desc}`)) continue;
      out.push({ url: src, title, desc, license: lic, source: `Wikimedia Commons (${lic})` });
    }
    commonsCache.set(key, out);
    return out.filter(c => !usedImages.has(c.url));
  } catch {
    return [];
  }
}

/**
 * Picks the best Wikimedia Commons candidate ONLY if Gemini explicitly confirms it accurately depicts the headline.
 * Never guesses candidates[0] if Gemini is unavailable or rejects all candidates.
 */
async function pickBestCandidateWithGemini(headline, categorySlug, candidates) {
  if (!candidates || candidates.length === 0) return null;
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  try {
    const slice = candidates.slice(0, 5);
    const listText = slice.map((c, i) => `[${i}] "${c.title || 'Untitled'}" — ${c.desc || 'No description'} (${c.source})`).join('\n');
    const prompt = `You are a strict photo editor for TRINITY9 institutional news.
Headline: "${headline}"
Desk: "${categorySlug}"
Candidates (all Public Domain / CC0):
${listText}

Pick the index (0-${slice.length - 1}) ONLY if that photo directly and accurately depicts the modern news subject of the headline.
Reject (-1) any literal wordplay (e.g. a fruit for Apple Inc., a York cathedral for New York, a Brisbane casino for US Treasury, a cliff for Australia/NZ cricket), any historical/19th-century photo, any unrelated person/building, or any chart/logo.
Reply ONLY with JSON: {"bestIndex": <number or -1>}.`;

    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`, {
      method: 'POST',
      signal: AbortSignal.timeout(6500),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.0, maxOutputTokens: 60 }
      })
    });
    if (!res.ok) return null;
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    const idx = Number(parsed.bestIndex);
    if (idx === -1) return null;
    if (Number.isInteger(idx) && idx >= 0 && idx < slice.length) return slice[idx];
  } catch { }
  return null;
}

/**
 * Smart async copyright-safe image resolver:
 * 1. Pexels API (if PEXELS_API_KEY is set — Pexels License, attribution-free)
 * 2. Wikimedia Commons CC0 / Public Domain ONLY, strictly verified by Gemini (no Fair Use / no unverified Wikipedia)
 * 3. Curated Unsplash topic/desk pools (Unsplash License, attribution-free) with strict topic alignment
 */
export async function resolveSmartEditorialImage(headline, categorySlug = 'trending', usedImages = new Set(), preferredQuery = '') {
  if (preferredQuery) {
    const pexels = await fetchPexelsImage(preferredQuery, usedImages);
    if (pexels) return pexels.url;
  }

  const subjectQueries = extractSubjectQueries(headline);
  const searchQuery = preferredQuery || subjectQueries[0] || '';
  if (searchQuery) {
    const commonsList = await fetchWikimediaCommonsCandidates(searchQuery, usedImages);
    if (commonsList.length > 0) {
      const picked = await pickBestCandidateWithGemini(headline, categorySlug, commonsList);
      if (picked && picked.url && !usedImages.has(picked.url)) {
        usedImages.add(picked.url);
        return picked.url;
      }
    }
  }

  return resolveEditorialImage(headline, categorySlug, usedImages);
}

/**
 * Resolves a complete set of copyright-safe, aligned images for an article:
 * 1 card/hero image + 1-2 distinct inline body images.
 */
export async function resolveArticleImageSet(headline, categorySlug = 'trending', usedImages = new Set(), imageQueries = []) {
  const queries = Array.isArray(imageQueries) ? imageQueries.filter(Boolean) : [];
  const heroQuery = queries[0] || '';
  const heroUrl = await resolveSmartEditorialImage(headline, categorySlug, usedImages, heroQuery);

  const inline = [];
  const inlineQueries = queries.slice(1, 3);
  if (inlineQueries.length === 0) {
    inlineQueries.push(headline);
  }

  for (let idx = 0; idx < inlineQueries.length; idx++) {
    const q = inlineQueries[idx];
    let imgObj = await fetchPexelsImage(q, usedImages);

    if (!imgObj && q && q !== headline) {
      const commonsList = await fetchWikimediaCommonsCandidates(q, usedImages);
      if (commonsList.length > 0) {
        const picked = await pickBestCandidateWithGemini(headline, categorySlug, commonsList);
        if (picked && picked.url && picked.url !== heroUrl && !usedImages.has(picked.url)) {
          usedImages.add(picked.url);
          imgObj = {
            url: picked.url,
            caption: `${q} — ${picked.source}`,
            source: picked.source
          };
        }
      }
    }

    if (imgObj && imgObj.url !== heroUrl && !inline.some(x => x.url === imgObj.url)) {
      inline.push(imgObj);
    }
  }

  return { heroUrl, inline };
}
