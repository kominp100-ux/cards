// 소재마다 종이색이 다르다. 사진 속 물건의 색이 또렷하면 그 색을 쓰고, 아니면 소재 이름으로 고르게 나눈다. 서버와 브라우저가 같은 색을 고른다
const PAPERS = ['pine', 'mustard', 'pink', 'sky', 'navy', 'brick'], PHOTO = { pine: 'education-test-prep-best-admissions-consulting food-coffee-best-capsule-coffee gaming-pc-best-general-5 home-garden-best-indoor-gardening home-garden-best-watering-equipment-2 pets-small-pets-best-aquarium-lighting pets-small-pets-best-fish-tank-filters pets-small-pets-best-general sports-golf-best-general-3 sports-team-best-general',
  mustard: 'food-instant-best-spicy-ramen',
  pink: 'webtoons-best-general-3',
  sky: 'baby-toys-best-sensory-toys-2 beauty-moisturizer-best-general-3 electronics-tvs-best-general-2 gaming-pc-best-general-2 lifestyle-pc-utilities-best-general-3 restaurant-brands-best-general sports-camping-best-general sports-water-best-general travel-countries-best-general-6 tv-drama-best-general-3',
  navy: 'electronics-gaming-best-general sports-team-best-general-3',
  brick: 'books-comics-best-general cafes-best-general education-best-general-3 electronics-phones-best-general-4 home-cookware-best-kitchen-knife restaurant-brands-best-general-4 sports-running-best-general travel-booking-best-general tv-comedy-best-general' };
const own = new Map(Object.entries(PHOTO).flatMap(([p, l]) => l.split(' ').map((s) => [s, p])));
export const paperOf = (slug) => { if (own.has(slug)) return own.get(slug); let h = 7; for (const c of String(slug)) h = (h * 1004 + c.charCodeAt(0)) % 9973; return PAPERS[h % 6]; };
