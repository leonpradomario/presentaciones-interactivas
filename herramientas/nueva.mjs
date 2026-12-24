// Crea presentaciones/<slug>/ con un boceto mínimo. No sobrescribe nada.
// Uso: node herramientas/nueva.mjs <slug> "Título"
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [slug, titulo] = process.argv.slice(2);
if (!slug || !titulo?.trim() || !/^[a-z0-9][a-z0-9-]{0,60}$/.test(slug)) {
  console.error('Uso: node herramientas/nueva.mjs <slug> "Título"\nEl slug va en minúsculas, con números y guiones: mi-charla');
  process.exit(1);
}

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const carpeta = path.join(raiz, 'presentaciones', slug);
if (fs.existsSync(carpeta)) {
  console.error(`Ya existe presentaciones/${slug}/. No se tocó nada.`);
  process.exit(1);
}

const boceto = {
  titulo: titulo.trim(),
  publico: 'Por definir',
  minutos: 10,
  idea: 'Por definir: lo que la sala debe recordar',
  estilo: { recomendado: 'noche', motivo: 'Se lee bien en una sala a oscuras.' },
  fuentes: [],
  preguntas: [],
  etapas: [{
    id: 'apertura',
    nombre: 'Apertura',
    proposito: 'Decir de qué trata y por qué importa.',
    laminas: [{
      id: 'portada',
      tipo: 'portada',
      titulo: titulo.trim(),
      mensaje: 'De qué trata la charla.',
      contenido: [],
      propuesta: 'Título grande y una frase de apoyo.',
      segundos: 30,
      fuentes: [],
    }],
  }],
};

fs.mkdirSync(path.join(carpeta, 'medios'), { recursive: true });
fs.writeFileSync(path.join(carpeta, 'boceto.json'), `${JSON.stringify(boceto, null, 2)}\n`, { flag: 'wx' });
console.log(`Listo: presentaciones/${slug}/\nRevisa el boceto en http://localhost:4321/boceto/${slug} (con node servidor.mjs abierto).`);
