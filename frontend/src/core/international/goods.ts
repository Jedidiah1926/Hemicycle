import type { Good, Matrix } from './types'

// The list is starting content. The engine reads only the fields below, so a
// scenario can replace every entry. Shares and coefficients are illustrative.
const g = (id: string, final: number, source: Good['source'], bulk: number, tradable: number, elasticity: number, extra: Partial<Good> = {}): Good =>
  ({ id, name: '', final, elasticity, bulk, tradable, storable: true, loss: 0.002, strategic: false, essential: false, specific: 0.5, source, ...extra })
export const defaultGoods: Good[] = [
  g('food', 7, 'agri', 1, 0.6, 0.25, { essential: true, loss: 0.01 }),
  g('crops', 1.5, 'agri', 1.1, 0.6, 0.3, { essential: true, loss: 0.01, specific: 0.8 }),
  g('coal', 0.2, 'resources', 1.4, 0.8, 0.3, { strategic: true, specific: 0.6 }),
  g('oil', 2, 'resources', 0.9, 1, 0.2, { strategic: true, essential: true, specific: 0.8 }),
  g('gas', 0.8, 'resources', 1.5, 0.7, 0.2, { strategic: true, essential: true, specific: 0.7 }),
  g('iron', 0, 'resources', 1.2, 1, 0.3, { strategic: true, specific: 0.9 }),
  g('steel', 0.3, 'manuf', 1.2, 0.8, 0.5, { strategic: true, specific: 0.8 }),
  g('metals', 0.2, 'resources', 1, 0.9, 0.5, { strategic: true, specific: 0.7 }),
  g('rare', 0, 'resources', 0.6, 1, 0.3, { strategic: true, specific: 0.9 }),
  g('power', 2.2, 'manuf', 1.9, 0.08, 0.2, { storable: false, loss: 1, essential: true, specific: 0.9 }),
  g('chemicals', 1, 'manuf', 0.9, 0.9, 0.6, { specific: 0.6 }),
  g('fertilizer', 0, 'manuf', 1, 0.9, 0.4, { specific: 0.7 }),
  g('machinery', 5, 'manuf', 0.8, 1, 0.8, { specific: 0.4 }),
  g('vehicles', 4, 'manuf', 0.9, 0.9, 1.1, { specific: 0.3 }),
  g('chips', 0.3, 'tech', 0.5, 1, 0.5, { strategic: true, specific: 0.95 }),
  g('electronics', 3.5, 'tech', 0.6, 1, 1, { specific: 0.6 }),
  g('medicine', 2, 'tech', 0.6, 0.9, 0.2, { essential: true, loss: 0.01, specific: 0.6 }),
  g('consumer', 9, 'manuf', 0.7, 0.9, 1, { specific: 0.3 }),
  g('arms', 1.2, 'tech', 0.7, 0.5, 0.3, { strategic: true, specific: 0.3 }),
  g('services', 59.8, 'services', 1, 0.07, 0.6, { storable: false, loss: 1, specific: 0.3 }),
]
// inputs[product][material]: value of material used per unit value of product.
export const defaultInputs: Matrix = {
  food: { crops: 0.34, power: 0.03, consumer: 0.03 },
  crops: { fertilizer: 0.08, oil: 0.04, machinery: 0.03 },
  coal: { machinery: 0.04, power: 0.03, steel: 0.01 },
  oil: { machinery: 0.04, power: 0.02, steel: 0.01 },
  gas: { machinery: 0.04, power: 0.02, steel: 0.01 },
  iron: { machinery: 0.04, power: 0.04 },
  steel: { iron: 0.16, coal: 0.12, power: 0.06 },
  metals: { power: 0.14, machinery: 0.03 },
  rare: { machinery: 0.04, chemicals: 0.05, power: 0.04 },
  power: { coal: 0.12, gas: 0.18, oil: 0.03, machinery: 0.02 },
  chemicals: { oil: 0.3, gas: 0.07, power: 0.05 },
  fertilizer: { gas: 0.32, chemicals: 0.08 },
  machinery: { steel: 0.14, metals: 0.05, electronics: 0.06, power: 0.02 },
  vehicles: { steel: 0.14, machinery: 0.06, chips: 0.04, electronics: 0.05, chemicals: 0.05 },
  chips: { rare: 0.03, chemicals: 0.08, power: 0.05, machinery: 0.07 },
  electronics: { chips: 0.17, metals: 0.05, rare: 0.02, chemicals: 0.04 },
  medicine: { chemicals: 0.18, power: 0.02 },
  consumer: { chemicals: 0.08, crops: 0.05, power: 0.03 },
  arms: { steel: 0.1, machinery: 0.08, electronics: 0.08, chips: 0.03 },
  services: { power: 0.02, electronics: 0.02, oil: 0.015 },
}
