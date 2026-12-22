// Título en pixel art dibujado por código, con el mismo estilo que los sprites.
const LETRAS = {
  D: ['######.', '##..###', '##...##', '##...##', '##...##', '##..###', '######.'],
  O: ['.#####.', '###.###', '##...##', '##...##', '##...##', '###.###', '.#####.'],
  N: ['##...##', '###..##', '####.##', '#######', '##.####', '##..###', '##...##'],
  G: ['.#####.', '###..##', '##.....', '##.####', '##...##', '###..##', '.######'],
  A: ['..###..', '.#####.', '###.###', '##...##', '#######', '##...##', '##...##'],
  S: ['.#####.', '##...##', '###....', '.#####.', '....###', '##...##', '.#####.'],
};
const FILAS = ['#e8fbff', '#b4ecff', '#7fdcff', '#5fd4ff', '#36a3d6', '#2478a8', '#17557c']; // brillo → sombra
const BORDE = '#06101c';

export function dibujarTitulo(texto) {
  const lienzo = document.createElement('canvas');
  lienzo.width = texto.length * 8 + 1;
  lienzo.height = 9;
  const g = lienzo.getContext('2d');
  const pintar = (dx, dy, color) => {
    [...texto].forEach((letra, i) => LETRAS[letra].forEach((fila, y) => {
      g.fillStyle = color ?? FILAS[y];
      [...fila].forEach((p, x) => p === '#' && g.fillRect(i * 8 + x + dx, y + dy, 1, 1));
    }));
  };
  pintar(1, 2, BORDE); // sombra desplazada
  pintar(0, 1);
  return lienzo;
}
