import { Booking, NotificationItem } from '@aura-stays/shared';

export const BRAND_LOGO_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrDlSly9sdrbUfM8EFu0Od4euJkSteihXMsop6BmnBqoW8k1ecwQyjRUb9Ev0jWISP51KW4-QI_6N1K5XXhGbtaRn9mei89M6o6V7xfXbVwJ2ZiPw3cwm6jO04NsNBco85-rModJ7-AIcBd0flQ-GGzPMpx8zd8FHve6DZ69gdTctyrkIxqTTLXUZGZDJH2gJl0Ec1XPZ1YomQzyyHSdG3jeGfM4JISezJE1hhD81tZgkw';

export const USER_AVATAR_URL =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAIRIdIm5AXk0-q6ChhUdvHZqRbN-K782n25NJVvQqQoMuI7-wCECirjOtn0QjhkNqSneQZdOUmoRDYb5llue9a29pllzXN7C_sK4w2cjPRhaJmw8nkohW1yRXSSBCXPe4jn6_JKow-an7MSEo22GsoZUYwW-aZgjmE5EdM63hdHE_kMJTV1TbhgsjIdURgUvC6-_MIXJfu9thYus35s2GaYB4q-ZSTwA0zrUgvnOHp';

export const KYOTO_MAP_URL =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuDfcADIbnWmFo9bEPJ1dRSwIWcdb8pZCcvPPhn9FpCTFoiX2LNXFM7IyTu0oQZJ-npxvlOhSDSBh6dKwA-rn78LDIk8cVhx5QN_oOsA345BcPWjvGd7KN2Zv51Bwg3PrvwlcX9PYShMJi81dvOn9Q-d6m6bt9M_fQSeiPecUhStmH5eLY_nZ-XyEUWCdlwjYD3W4DxpdqhAs9C2Ci3lX2NrpH2hqEsS65da0HpN_nZ7';

export const KYOTO_CENTER = { lat: 35.0037, lng: 135.7785 };

export const DESTINATIONS = [
  { name: 'Kyoto, Japan', subtitle: 'Traditional machiya to modern sanctuary retreats' },
  { name: 'Tokyo, Japan', subtitle: 'Architectural towers and hidden neighborhood stays' },
  { name: 'Hakone, Japan', subtitle: 'Mountain thermal springs and cedar forest pavilions' },
  { name: 'Kanazawa, Japan', subtitle: 'Craft districts, castle gardens, and samurai quarters' },
];

export const INITIAL_BOOKINGS: Booking[] = [
  {
    id: 'bk-kyoto-spring',
    confirmationCode: 'AUR-8842-KYO',
    stayId: 'sowaka-heritage-ryokan',
    stayName: 'Sowaka Heritage Ryokan',
    stayImage:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAopQm9pwoC7U-xhpJJ7qbLWWvytPUapayz8skz7vX6rA2FYnzZz_iXR9Hf2tH9UKo5Y2S7gTuw4X3YMzq9jgOQVtkg_tLXfFSu2mdZZSLgFvhuLQ5x2zFBIzi_pZWQ2H_zony6JiUFNhW4c-unEnbxGBwd0s9OG3p86migGRHNaLw41cBUUYPkFOlQ8_eJwfK9ETlRADk2GMVgQickgATob2mzSEQOnHpA50RHxrOf',
    neighborhood: 'Gion District, Kyoto',
    roomName: 'Gion Annex Tatami Room',
    checkIn: '2026-11-12',
    checkOut: '2026-11-15',
    checkInTime: '3:00 PM',
    nights: 3,
    guests: 2,
    totalPaid: 1495,
    status: 'Confirmed',
    freeCancellation: true,
    bookedAt: '2 weeks ago',
    specialRequest: 'Early luggage drop-off at 11:30 AM & vegetarian kaiseki breakfast.',
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: '14% Seasonal Rate on Sowaka Ryokan',
    body: 'Your saved stay in Gion dropped from $520 to $445/night for Oct 14–19.',
    time: '12m ago',
    unread: true,
    stayId: 'sowaka-heritage-ryokan',
  },
  {
    id: 'notif-2',
    title: 'Only 2 rooms left at The Celestine',
    body: 'Garden Courtyard King availability is filling quickly for your Kyoto dates.',
    time: '2h ago',
    unread: true,
    stayId: 'celestine-higashiyama',
  },
  {
    id: 'notif-3',
    title: 'Concierge note for your November stay',
    body: 'Sowaka Heritage Ryokan confirmed your private hinoki bath reservation.',
    time: 'Yesterday',
    unread: false,
    stayId: 'sowaka-heritage-ryokan',
  },
];
