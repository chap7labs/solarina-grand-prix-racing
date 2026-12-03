/**
 * Solarina Grand Prix (1966) — Mediterranean Riviera Circuit Registry
 * Pure ES module with zero external dependencies.
 */

export const CIRCUIT_ORDER = ['porto-solare', 'capo-vento', 'faro-doppio'];

const pr = (kind, x, y, angle = 0, scale = 1, color) => (color ? { kind, x, y, angle, scale, color } : { kind, x, y, angle, scale });

export const CIRCUITS = {
  'porto-solare': {
    id: 'porto-solare',
    name: 'Porto Solare',
    subtitle: 'Harbor Viaduct',
    atmosphere: 'daylight',
    laps: 3,
    roadHalfWidth: 62,
    bridgeSpan: null,
    viaductRange: { tStart: 0.16, tEnd: 0.34 },
    controlPoints: [
      { x: 0, y: 680 }, { x: 380, y: 680 }, { x: 820, y: 660 }, { x: 1220, y: 460 },
      { x: 1420, y: 60 }, { x: 1380, y: -380 }, { x: 1080, y: -760 }, { x: 600, y: -900 },
      { x: 40, y: -880 }, { x: -560, y: -900 }, { x: -1120, y: -840 }, { x: -1360, y: -560 },
      { x: -1180, y: -280 }, { x: -720, y: -260 }, { x: -560, y: -20 }, { x: -940, y: 170 },
      { x: -1200, y: 450 }, { x: -860, y: 670 }, { x: -380, y: 680 },
    ],
    waterPolygons: [
      [
        { x: -2400, y: 920 }, { x: 880, y: 920 }, { x: 880, y: 380 },
        { x: 1160, y: 180 }, { x: 1180, y: -340 }, { x: 920, y: -640 },
        { x: 940, y: -1500 }, { x: 2400, y: -1500 }, { x: 2400, y: 1600 },
        { x: -2400, y: 1600 },
      ],
    ],
    landZones: [
      [
        { x: -1800, y: -1200 }, { x: 940, y: -1200 }, { x: 920, y: -640 }, { x: 1160, y: -340 },
        { x: 1140, y: 180 }, { x: 880, y: 380 }, { x: 880, y: 880 }, { x: -1800, y: 880 },
      ],
    ],
    brakingZones: [
      { id: 'ps-harbor-turn', name: 'Molo Entry', tStart: 0.09, tEnd: 0.145, apexT: 0.15, side: 1, boardMeters: [100, 50] },
      { id: 'ps-belvedere', name: 'Viaduct Exit', tStart: 0.27, tEnd: 0.31, apexT: 0.315, side: 1, boardMeters: [100, 50] },
      { id: 'ps-villa-hairpin', name: 'Villa Hairpin', tStart: 0.57, tEnd: 0.62, apexT: 0.625, side: 1, boardMeters: [100, 50] },
      { id: 'ps-marina-chicane', name: 'Marina Chicane', tStart: 0.70, tEnd: 0.75, apexT: 0.755, side: -1, boardMeters: [100, 50] },
    ],
    gravelZones: [
      { tStart: 0.13, tEnd: 0.18, side: 1, width: 58 },
      { tStart: 0.60, tEnd: 0.67, side: 1, width: 66 },
      { tStart: 0.83, tEnd: 0.89, side: 1, width: 56 },
    ],
    props: [
      pr('grandstand', 60, 550, 0, 1.15), pr('grandstand', -240, 550, 0, 1.05), pr('grandstand', 140, 810, 3.14, 1.1),
      pr('arch', 960, 710, -0.42, 1.05), pr('arch', 1120, -900, -2.25, 1.05),
      pr('villa', -1580, -740, 0.4, 1.25, '#EAD8BE'), pr('villa', -1540, -420, 0.1, 1.1, '#F2E5D0'),
      pr('villa', -920, -560, -0.2, 1.15, '#E8CFA8'), pr('villa', 280, -1080, 0, 1.2, '#EFE2CE'),
      pr('villa', -320, -1070, 0.05, 1.05, '#E7D1B2'), pr('villa', -1360, 260, 0.6, 1.1, '#F0DFC6'),
      pr('villa', -640, 440, 0.2, 1, '#EAD5B5'), pr('villa', 760, 490, -0.15, 1.1, '#EAD8BE'),
      pr('villa', 560, 490, 0.05, 1.05, '#F0DFC6'), pr('villa', 960, 290, -0.35, 1.15, '#EFE2CE'),
      pr('cypress', -1490, -620), pr('cypress', -1510, -560, 0, 0.9), pr('cypress', -1320, -960, 0, 1.1),
      pr('cypress', -940, -990), pr('cypress', -780, -430, 0, 0.95), pr('cypress', -720, -450, 0, 1.05),
      pr('cypress', -240, -730), pr('cypress', 180, -720, 0, 0.95), pr('cypress', 540, -730, 0, 1.1),
      pr('cypress', 760, -1040), pr('cypress', -1300, 640, 0, 1.05), pr('cypress', -680, 820, 0, 0.95),
      pr('cypress', 850, 440), pr('cypress', 865, 415, 0, 0.92), pr('cypress', 670, 505, 0, 1.05),
      pr('cypress', 1020, 210),
      pr('pine', -240, -1060, 0, 1.2), pr('pine', 480, -1060, 0, 1.15), pr('pine', -60, -480, 0, 1.25),
      pr('pine', 240, -320, 0, 1.15), pr('pine', -140, 120, 0, 1.2), pr('pine', 340, 260, 0, 1.1),
      pr('pine', -460, 340, 0, 1.05), pr('pine', -1360, -40, 0, 1.15), pr('pine', 760, 350, 0, 1.18),
      pr('pine', 1030, 120, 0, 1.12), pr('pine', 640, 420, 0, 1.1),
      pr('yacht', 1720, 220, -1.1, 1.15), pr('yacht', 1680, -240, -0.8), pr('yacht', 1860, -580, -1.3, 1.2),
      pr('yacht', 1260, 1080, 0.3, 1.05), pr('yacht', 420, 1120, 0.15, 1.15), pr('yacht', -460, 1090, -0.2),
      pr('yacht', 1540, 480, -1.15, 1.05), pr('yacht', 1580, 620, -1.35, 0.95),
    ],
  },

  'capo-vento': {
    id: 'capo-vento',
    name: 'Capo Vento',
    subtitle: 'Cliffside Hairpins',
    atmosphere: 'daylight',
    laps: 3,
    roadHalfWidth: 58,
    bridgeSpan: null,
    viaductRange: null,
    controlPoints: [
      { x: 0, y: 680 }, { x: 360, y: 680 }, { x: 760, y: 680 }, { x: 1220, y: 660 },
      { x: 1520, y: 480 }, { x: 1460, y: 200 }, { x: 1040, y: 120 }, { x: 560, y: 140 },
      { x: 120, y: 0 }, { x: -120, y: -190 }, { x: 180, y: -440 }, { x: 820, y: -560 },
      { x: 1140, y: -780 }, { x: 960, y: -1040 }, { x: 420, y: -1040 }, { x: -240, y: -960 },
      { x: -900, y: -960 }, { x: -1460, y: -820 }, { x: -1620, y: -520 }, { x: -1340, y: -280 },
      { x: -820, y: -240 }, { x: -720, y: 40 }, { x: -1180, y: 240 }, { x: -1380, y: 500 },
      { x: -1040, y: 670 }, { x: -460, y: 680 },
    ],
    waterPolygons: [
      [{ x: -2400, y: 880 }, { x: 2400, y: 880 }, { x: 2400, y: 1600 }, { x: -2400, y: 1600 }],
      [{ x: 1660, y: -1400 }, { x: 2400, y: -1400 }, { x: 2400, y: 920 }, { x: 1660, y: 920 }],
      [{ x: -2400, y: -1400 }, { x: -1760, y: -1400 }, { x: -1760, y: 920 }, { x: -2400, y: 920 }],
    ],
    landZones: [
      [{ x: -1760, y: -1240 }, { x: 1660, y: -1240 }, { x: 1660, y: 880 }, { x: -1760, y: 880 }],
    ],
    brakingZones: [
      { id: 'cv-capo-east', name: 'Capo Switchback', tStart: 0.095, tEnd: 0.14, apexT: 0.145, side: 1, boardMeters: [100, 50] },
      { id: 'cv-belvedere', name: 'Belvedere Hairpin', tStart: 0.385, tEnd: 0.43, apexT: 0.435, side: 1, boardMeters: [100, 50] },
      { id: 'cv-rocca-west', name: 'Rocca Switchback', tStart: 0.65, tEnd: 0.695, apexT: 0.70, side: 1, boardMeters: [100, 50] },
      { id: 'cv-promenade', name: 'Cliff Sweeper', tStart: 0.83, tEnd: 0.875, apexT: 0.88, side: 1, boardMeters: [100, 50] },
    ],
    gravelZones: [
      { tStart: 0.13, tEnd: 0.19, side: 1, width: 68 },
      { tStart: 0.42, tEnd: 0.48, side: 1, width: 68 },
      { tStart: 0.68, tEnd: 0.74, side: 1, width: 66 },
      { tStart: 0.86, tEnd: 0.91, side: 1, width: 62 },
    ],
    props: [
      pr('grandstand', 40, 555, 0, 1.1), pr('grandstand', -250, 555), pr('grandstand', 120, 800, 3.14, 1.05),
      pr('villa', 1300, -320, -0.3, 1.2, '#EAD8BE'), pr('villa', 760, -1170, 0.1, 1.15, '#F1E2CA'),
      pr('villa', -540, -1140, 0, 1.1, '#E5CFAF'), pr('villa', -1620, -1020, 0.45, 1.2, '#EFE0C9'),
      pr('villa', -1580, 120, 0.2, 1.1, '#EAD5B5'), pr('villa', 520, 380, -0.1, 1.05, '#F0DFC6'),
      pr('cypress', 1180, -360), pr('cypress', 1240, -420, 0, 0.95), pr('cypress', 640, -1160, 0, 1.05),
      pr('cypress', 140, -1180), pr('cypress', -420, -1140, 0, 0.95), pr('cypress', -1080, -1120, 0, 1.1),
      pr('cypress', -1620, -220), pr('cypress', -1560, 740, 0, 1.05), pr('cypress', -540, 340, 0, 0.95),
      pr('pine', 740, -240, 0, 1.2), pr('pine', 420, -780, 0, 1.15), pr('pine', -480, -640, 0, 1.25),
      pr('pine', -1040, -620, 0, 1.15), pr('pine', 960, 380, 0, 1.1), pr('pine', -460, 420, 0, 1.15),
      pr('pine', 1380, -40, 0, 1.1), pr('pine', -1540, 340, 0, 1.05),
      pr('yacht', 960, 1080, 0.2, 1.15), pr('yacht', -240, 1120, -0.15, 1.05), pr('yacht', -1160, 1060, 0.35, 1.1),
      pr('yacht', 1860, 340, -1.2, 1.2), pr('yacht', 1890, -420, -0.9, 1.05), pr('yacht', -1940, -120, 1.3, 1.15),
    ],
  },

  'faro-doppio': {
    id: 'faro-doppio',
    name: 'Faro Doppio',
    subtitle: 'Lighthouse Figure-8',
    atmosphere: 'twilight',
    laps: 3,
    roadHalfWidth: 60,
    viaductRange: null,
    bridgeSpan: {
      overTStart: 0.22,
      overTEnd: 0.28,
      underTStart: 0.735,
      underTEnd: 0.798,
      crossPoint: { x: 0, y: 0 },
    },
    controlPoints: [
      { x: 0, y: 680 }, { x: 420, y: 680 }, { x: 980, y: 660 }, { x: 1260, y: 460 },
      { x: 1060, y: 220 }, { x: 560, y: 240 }, { x: 240, y: 240 }, { x: 0, y: 0 },
      { x: -240, y: -240 }, { x: -620, y: -440 }, { x: -1180, y: -560 }, { x: -1340, y: -860 },
      { x: -820, y: -1040 }, { x: 0, y: -1020 }, { x: 840, y: -960 }, { x: 1180, y: -680 },
      { x: 880, y: -360 }, { x: 240, y: -240 }, { x: 0, y: 0 }, { x: -240, y: 240 },
      { x: -640, y: 400 }, { x: -1120, y: 460 }, { x: -1180, y: 650 }, { x: -760, y: 680 },
      { x: -420, y: 680 },
    ],
    waterPolygons: [
      [
        { x: -2400, y: -1500 }, { x: -1560, y: -1500 }, { x: -1520, y: -320 },
        { x: -1360, y: -240 }, { x: -1080, y: -220 }, { x: -820, y: -175 },
        { x: -620, y: -110 }, { x: -515, y: -25 }, { x: -535, y: 55 },
        { x: -680, y: 105 }, { x: -940, y: 145 }, { x: -1240, y: 185 },
        { x: -1440, y: 240 }, { x: -1460, y: 900 }, { x: -2400, y: 900 },
      ],
      [
        { x: -2400, y: 900 }, { x: 2400, y: 900 }, { x: 2400, y: 1600 }, { x: -2400, y: 1600 },
      ],
      [
        { x: 1580, y: -1500 }, { x: 2400, y: -1500 }, { x: 2400, y: 900 }, { x: 1580, y: 900 },
      ],
    ],
    landZones: [
      [
        { x: -1560, y: -1280 }, { x: 1580, y: -1280 }, { x: 1580, y: 900 },
        { x: -1460, y: 900 }, { x: -1440, y: 240 }, { x: -1520, y: -320 },
      ],
    ],
    brakingZones: [
      { id: 'fd-east-hairpin', name: 'Faro East Turn', tStart: 0.11, tEnd: 0.16, apexT: 0.165, side: 1, boardMeters: [100, 50] },
      { id: 'fd-headland-west', name: 'Headland Loop', tStart: 0.34, tEnd: 0.40, apexT: 0.405, side: 1, boardMeters: [100, 50] },
      { id: 'fd-north-east', name: 'Pineta Bend', tStart: 0.60, tEnd: 0.66, apexT: 0.665, side: 1, boardMeters: [100, 50] },
      { id: 'fd-west-chicane', name: 'Porto Loop', tStart: 0.84, tEnd: 0.90, apexT: 0.905, side: 1, boardMeters: [100, 50] },
    ],
    gravelZones: [
      { tStart: 0.14, tEnd: 0.20, side: 1, width: 64 },
      { tStart: 0.38, tEnd: 0.44, side: 1, width: 66 },
      { tStart: 0.63, tEnd: 0.69, side: 1, width: 62 },
      { tStart: 0.88, tEnd: 0.93, side: 1, width: 60 },
    ],
    props: [
      pr('lighthouse', -320, -110, 0, 1.35),
      pr('grandstand', 40, 555, 0, 1.15), pr('grandstand', -240, 555, 0, 1.05), pr('grandstand', 120, 805, 3.14, 1.1),
      pr('villa', -520, -210, 0.25, 1.15, '#EAD8BE'), pr('villa', 300, 70, -0.2, 1.1, '#F0DFC6'),
      pr('villa', -1020, -1180, 0.1, 1.2, '#EAD8BE'), pr('villa', 320, -1190, -0.05, 1.15, '#F1E2CA'),
      pr('villa', 1360, -520, -0.4, 1.15, '#E8CFA8'), pr('villa', -960, -220, 0.2, 1.1, '#EFE2CE'),
      pr('villa', 740, 450, -0.15, 1.05, '#E7D1B2'),
      pr('cypress', -410, -160), pr('cypress', -450, -120, 0, 0.92), pr('cypress', -220, -40, 0, 0.95),
      pr('cypress', 220, -40), pr('cypress', -1460, -420), pr('cypress', -1380, -300, 0, 0.95),
      pr('cypress', -1140, -1140, 0, 1.05), pr('cypress', -480, -1180), pr('cypress', 560, -1160, 0, 1.05),
      pr('cypress', 1320, -920), pr('cypress', 1380, -180, 0, 0.95), pr('cypress', -1340, 360, 0, 1.05),
      pr('pine', -380, 20, 0, 1.15), pr('pine', -640, -220, 0, 1.15), pr('pine', 180, -390, 0, 1.1),
      pr('pine', -480, -740, 0, 1.25), pr('pine', 420, -680, 0, 1.2), pr('pine', 0, -620, 0, 1.15),
      pr('pine', -580, 120, 0, 1.2), pr('pine', 520, -60, 0, 1.15), pr('pine', -720, -780, 0, 1.1),
      pr('pine', 760, -640, 0, 1.1), pr('pine', -640, 820),
      pr('yacht', -780, -20, 0.45, 1.1), pr('yacht', -1120, -60, 0.75, 1.15),
      pr('yacht', -1780, 180, 0.9, 1.2), pr('yacht', -1840, -560, 1.2, 1.1), pr('yacht', -1720, 740, 0.6, 1.05),
      pr('yacht', 720, 1090, 0.1, 1.15), pr('yacht', -240, 1120, -0.2, 1.1),
      pr('yacht', 1820, 160, -1.1, 1.15), pr('yacht', 1790, -440, -0.85, 1.05),
    ],
  },
};

export function getCircuitById(id) {
  return CIRCUITS[id] || CIRCUITS[CIRCUIT_ORDER[0]];
}
