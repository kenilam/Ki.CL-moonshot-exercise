const UNITS = {
  design: {
    address: '/design',
    env: 'KICL_DESIGN_URL',
    local: 'http://localhost:3200',
  },
  moonshot: {
    address: '/moonshot',
    env: 'KICL_MOONSHOT_URL',
    local: 'http://localhost:3301',
  },
} as const;

export { UNITS };
