// Le garage : voitures inventées, sans marque réelle. Les modèles sont dans vehicles-hero*.js, la conduite dans physics.js (setSpec).
// spec : facteurs autour de 1 (1 = la voiture d'origine). size : longueur, largeur (sans rétroviseurs), hauteur en mètres, mesurées sur les modèles ; elles servent aux collisions.
export const CARS = [
  { id: 'gainde', name: 'Gaïndé GT', kind: 'Supercar', text: 'Le lion : long capot, toit noir, très rapide.', paint: '#2f5ff5', paintable: true, size: [4.72, 1.98, 1.21], spec: { power: 1, grip: 1, traction: 1, drag: 1, gears: 1, brake: 1, lean: 1 } },
  { id: 'ndar', name: 'Ndar', kind: 'Citadine', text: 'Petite, vive, facile à placer.', paint: '#ffd23f', paintable: true, size: [3.92, 1.75, 1.56], spec: { power: .26, grip: .88, traction: .68, drag: 1.15, gears: .55, brake: .9, lean: 1.5 } },
  { id: 'medina', name: 'Médina 74', kind: 'Classique', text: 'Berline des années 70, tout en glisse.', paint: '#c8432e', paintable: true, size: [4.52, 1.84, 1.41], spec: { power: .2, grip: .68, traction: .58, drag: 1.02, gears: .52, brake: .72, lean: 2.3 } },
  { id: 'teranga', name: 'Teranga 4x4', kind: 'Tout-terrain', text: 'Haute, solide, elle pousse les autres.', paint: '#e9e5da', paintable: true, size: [4.94, 2.01, 2.19], spec: { power: .28, grip: .8, traction: .84, drag: 1.55, gears: .5, brake: .84, lean: 2.1 } },
  { id: 'taxi', name: 'Taxi Ndakaaru', kind: 'Taxi', text: 'Vieux, cabossé, jaune et noir : le roi de la ville.', paint: '#f2b705', paintable: false, size: [4.36, 1.84, 1.62], spec: { power: .17, grip: .76, traction: .54, drag: 1.1, gears: .47, brake: .76, lean: 2 } },
  { id: 'pickup', name: 'Baol 4', kind: 'Pick-up', text: 'Double cabine, benne chargée, prêt pour la piste.', paint: '#2f6b4f', paintable: true, size: [5.22, 1.92, 1.76], spec: { power: .24, grip: .74, traction: .74, drag: 1.5, gears: .49, brake: .8, lean: 1.9 } },
  { id: 'rapide', name: 'Car rapide', kind: 'Minibus', text: 'Bleu, jaune, peint à la main. Lent, mais mythique.', paint: '#1f5fc4', paintable: false, size: [6.31, 2.08, 2.72], spec: { power: .13, grip: .64, traction: .44, drag: 1.9, gears: .37, brake: .62, lean: 2.3 } },
];
export const carById = (id) => CARS.find((c) => c.id === id) ?? CARS[0];
