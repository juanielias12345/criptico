'use strict';

// Datos lingüísticos del español para validar y generar crípticos.
// Las listas son deliberadamente conservadoras: un indicador o una abreviatura
// desconocidos no invalidan la pista, pero quedan como advertencia para revisión.

const abbreviations = {
  // puntos cardinales
  'NORTE': ['N'], 'SUR': ['S'], 'ESTE': ['E'], 'OESTE': ['O'], 'ORIENTE': ['E'], 'OCCIDENTE': ['O'],
  // ajedrez
  'REY': ['R'], 'DAMA': ['D'], 'REINA': ['D'], 'TORRE': ['T'], 'ALFIL': ['A'], 'CABALLO': ['C'], 'PEON': ['P'],
  // números romanos
  'UNO': ['I'], 'CINCO': ['V'], 'DIEZ': ['X'], 'CINCUENTA': ['L'], 'CIEN': ['C'], 'QUINIENTOS': ['D'], 'MIL': ['M'],
  'UNOROMANO': ['I'], 'CINCOROMANO': ['V'], 'DIEZROMANO': ['X'],
  // química
  'OXIGENO': ['O'], 'HIDROGENO': ['H'], 'CARBONO': ['C'], 'NITROGENO': ['N'], 'AZUFRE': ['S'], 'FOSFORO': ['P'],
  'COBALTO': ['CO'], 'COBRE': ['CU'], 'HIERRO': ['FE'], 'ORO': ['AU'], 'PLATA': ['AG'], 'CALCIO': ['CA'],
  'SODIO': ['NA'], 'POTASIO': ['K'], 'ESTAÑO': ['SN'], 'PLOMO': ['PB'], 'HELIO': ['HE'], 'NEON': ['NE'],
  'RADIO': ['RA'], 'TITANIO': ['TI'], 'LITIO': ['LI'], 'BORO': ['B'], 'ARGON': ['AR'], 'URANIO': ['U'],
  // notas musicales (fragmentos completos)
  'NOTA': ['DO', 'RE', 'MI', 'FA', 'SOL', 'LA', 'SI'], 'NOTAMUSICAL': ['DO', 'RE', 'MI', 'FA', 'SOL', 'LA', 'SI'],
  // otras convencionales
  'SANTO': ['S', 'SAN', 'STO'], 'SAN': ['S'], 'SEÑOR': ['SR'], 'SEÑORA': ['SRA'], 'USTED': ['UD', 'VD'],
  'METRO': ['M'], 'KILO': ['K', 'KG'], 'LITRO': ['L'], 'GRAMO': ['G'], 'SEGUNDO': ['S'], 'HORA': ['H'],
  'NUMEROPI': ['PI'], 'PI': ['PI'], 'NADA': ['O'], 'CERO': ['O'],
  // más números romanos (paquetes editoriales, docs/PAQUETES.md)
  'DOS': ['II'], 'TRES': ['III'], 'CUATRO': ['IV'], 'SEIS': ['VI'], 'SIETE': ['VII'], 'NUEVE': ['IX'], 'ONCE': ['XI'],
  'VEINTE': ['XX'], 'CUARENTA': ['XL'], 'SESENTA': ['LX'],
  // más símbolos químicos
  'ZINC': ['ZN'], 'MERCURIO': ['HG'], 'CLORO': ['CL'], 'FLUOR': ['F'], 'YODO': ['I'], 'NIQUEL': ['NI'], 'ALUMINIO': ['AL'],
  'SILICIO': ['SI'], 'MAGNESIO': ['MG'], 'BARIO': ['BA'], 'CROMO': ['CR'], 'ARSENICO': ['AS'], 'PLATINO': ['PT'],
  'VANADIO': ['V'], 'GALIO': ['GA'], 'GERMANIO': ['GE'], 'SELENIO': ['SE'], 'BROMO': ['BR'], 'ITRIO': ['Y'], 'CADMIO': ['CD'],
  'INDIO': ['IN'], 'TELURO': ['TE'], 'XENON': ['XE'], 'CESIO': ['CS'], 'LANTANO': ['LA'], 'CERIO': ['CE'], 'TALIO': ['TL'],
  'BISMUTO': ['BI'], 'POLONIO': ['PO'], 'RADON': ['RN'], 'TORIO': ['TH'], 'PLUTONIO': ['PU'], 'MANGANESO': ['MN'],
  'BERILIO': ['BE'], 'MOLIBDENO': ['MO'], 'RUTENIO': ['RU'], 'RODIO': ['RH'], 'PALADIO': ['PD'], 'IRIDIO': ['IR'],
  'OSMIO': ['OS'], 'NOBELIO': ['NO'], 'TANTALO': ['TA'], 'ERBIO': ['ER'], 'EUROPIO': ['EU'], 'HOLMIO': ['HO'],
  'ACTINIO': ['AC'], 'ASTATO': ['AT'], 'RENIO': ['RE'], 'ANTIMONIO': ['SB'], 'AMERICIO': ['AM'], 'NEPTUNIO': ['NP'],
  'PROTACTINIO': ['PA'], 'TUNGSTENO': ['W'], 'WOLFRAMIO': ['W'],
  // unidades y otras convencionales
  'VATIO': ['W'], 'VOLTIO': ['V'], 'AMPERIO': ['A'], 'TONELADA': ['T'], 'KILOMETRO': ['KM'], 'CENTIMETRO': ['CM'],
  'MILIMETRO': ['MM'], 'IZQUIERDA': ['I'], 'DERECHA': ['D'],
};

// Nombres de las letras: "pierde la ele" → L.
const letterNames = {
  'A': 'A', 'BE': 'B', 'CE': 'C', 'DE': 'D', 'E': 'E', 'EFE': 'F', 'GE': 'G', 'HACHE': 'H', 'I': 'I',
  'JOTA': 'J', 'KA': 'K', 'ELE': 'L', 'EME': 'M', 'ENE': 'N', 'EÑE': 'Ñ', 'O': 'O', 'PE': 'P', 'CU': 'Q',
  'ERRE': 'R', 'ESE': 'S', 'TE': 'T', 'U': 'U', 'UVE': 'V', 'VE': 'V', 'EQUIS': 'X', 'YE': 'Y', 'ZETA': 'Z', 'ZEDA': 'Z',
};

const indicators = {
  anagram: ['revuelto', 'revuelta', 'revueltos', 'loco', 'loca', 'alocado', 'alocada', 'mezclado', 'mezcla', 'desordenado', 'desorden',
    'agitado', 'roto', 'rota', 'raro', 'rara', 'alterado', 'alterada', 'cambiado', 'confundido', 'confuso',
    'caótico', 'extraño', 'reformado', 'nuevo', 'bailando', 'baila', 'mal', 'malo', 'arreglado', 'transformado',
    'alborotado', 'en desorden', 'con desorden', 'enredado', 'deshecho', 'disparatado', 'lío',
    'desordenada', 'desarmado', 'desarmada', 'gastado', 'gastada', 'distraído', 'distraída', 'torpe', 'averiado',
    'averiada', 'desafinado', 'desafinados', 'enloquecido', 'enloquecida', 'caído', 'caída', 'perdido', 'perdida',
    'derramado', 'derramada',
    'nervioso', 'nerviosa', 'agitada', 'revuelve', 'reparte', 'arregla', 'compone', 'inquieto', 'inquieta', 'salvaje', 'suelto', 'suelta', 'herido', 'herida', 'en ruinas', 'reformada', 'destrozado', 'destrozada', 'extraviado', 'extraviada', 'borracho', 'borracha', 'enloquece', 'retorcido', 'retorcida', 'furioso', 'furiosa', 'trastornado', 'trastornada', 'desquiciado', 'desquiciada', 'disfrazado', 'disfrazada', 'cambia', 'altera', 'moldea', 'reorganiza', 'desarma', 'sacude', 'revuelven', 'mezclan'],
  hidden: ['esconde', 'esconden', 'escondido', 'oculta', 'oculto', 'guarda', 'contiene', 'encierra', 'en', 'dentro de',
    'parte de', 'algo de', 'tiene', 'alberga', 'lleva dentro',
    'escondida', 'escondidos', 'ocultan', 'ocultos', 'incluye', 'encubre', 'esconde en', 'oculto en', 'parcialmente'],
  reversal: ['de vuelta', 'al revés', 'vuelto', 'vueltos', 'vuelve', 'que vuelve', 'que regresan', 'que regresa',
    'regresa', 'retrocede', 'hacia atrás', 'invertido', 'se da vuelta', 'se dan vuelta', 'devuelto', 'volviendo',
    'en retroceso', 'dados vuelta',
    'retrocediendo', 'para atrás', 'regresando', 'devuelve', 'devuelta', 'vuelta', 'gira', 'girando', 'reculando', 'de regreso', 'invertida', 'volteado', 'volteada', 'que retrocede'],
  container: ['guarda', 'guardo', 'guardando', 'contiene', 'encierra', 'abraza', 'rodea', 'recibe', 'toma', 'alberga',
    'envuelve', 'con dentro', 'por dentro', 'que guarda', 'atrapa', 'acoge',
    'ciñe', 'cubre', 'tapa', 'envuelven', 'rodean', 'abrazan', 'encierran', 'contienen', 'guardan', 'acogen', 'atrapan', 'reciben', 'toman', 'protege', 'esconde dentro'],
  insertion: ['en', 'dentro de', 'entre', 'metido en', 'dentro', 'adentro',
    'metida en', 'metidos en', 'en medio de', 'dentro del', 'adentro de', 'en el centro de', 'penetra', 'se mete en', 'entra en', 'invade'],
  deletion_first: ['sin principio', 'sin cabeza', 'descabezado', 'descabezada', 'sin comienzo', 'decapitado', 'sin inicio',
    'decapitada', 'descabezados', 'pierde la cabeza', 'sin el principio', 'sin arranque', 'sin su inicio'],
  deletion_last: ['sin fin', 'sin final', 'infinito', 'sin cola', 'corto', 'inacabado', 'sin terminar', 'sin acabar',
    'casi', 'acortado', 'acortada', 'sin el final', 'sin punta', 'sin rabo', 'cortado', 'cortada', 'sin remate', 'interminable', 'incompleto', 'incompleta'],
  deletion_letter: ['pierde', 'sin', 'quita', 'perdiendo', 'que pierde', 'le falta', 'sin la', 'pierde la',
    'sin corazón', 'descorazonado', 'descorazonada', 'vacío', 'vacía', 'pierden', 'sin su', 'perdió', 'suelta', 'deja', 'abandona'],
  homophone: ['se oye', 'según se oye', 'suena', 'suena a', 'dicen', 'de oído', 'en voz alta', 'oímos', 'según dicen',
    'que suena', 'se escucha',
    'oído', 'se dice', 'al oído', 'escuchado', 'escuchada', 'de palabra', 'por radio'],
  initials: ['al principio', 'al inicio', 'al comienzo', 'inicialmente', 'iniciales', 'cabezas', 'primeras', 'comienzos de', 'principios de',
    'cabezas de', 'primeras letras de', 'al empezar', 'para empezar', 'inicios de', 'líderes de'],
  charade: ['con', 'y', 'más', 'tras', 'después de', 'antes de', 'junto a', 'sobre'],
};

// Palabras de enlace aceptadas entre definición y juego de palabras.
const linkWords = ['para', 'por', 'de', 'del', 'en', 'y', 'es', 'que', 'con', 'da', 'dan', 'hace', 'se', 'a', 'al',
  'el', 'la', 'los', 'las', 'un', 'una', 'lo', 'forma', 'forman', 'son', 'resulta', 'donde', 'como', 'ante', 'o', 'hacia',
  'regala', 'e', 'u', 'su', 'sus', 'le', 'les', 'me', 'te', 'mi', 'nos', 'pero', 'cuando', 'si', 'tras', 'sobre'];

// Rasgos fonéticos por variante. Seseo: Z/C(e,i) suenan como S. Yeísmo: LL suena como Y.
function phoneticKey(word, features = []) {
  let w = word;
  w = w.replace(/CH/g, '§');            // proteger CH antes de quitar la H
  w = w.replace(/H/g, '');              // H muda
  w = w.replace(/§/g, 'CH');
  w = w.replace(/V/g, 'B');             // B y V no se distinguen
  w = w.replace(/QU(?=[EI])/g, 'K');
  w = w.replace(/C(?=[AOU]|[^EIH]|$)/g, 'K');
  w = w.replace(/GU(?=[EI])/g, 'G');
  w = w.replace(/G(?=[EI])/g, 'J');
  w = w.replace(/X(?=[AEIOU])/g, 'KS');
  if (features.includes('seseo')) {
    w = w.replace(/Z/g, 'S').replace(/C(?=[EI])/g, 'S');
  } else {
    w = w.replace(/C(?=[EI])/g, 'Z');
  }
  if (features.includes('yeismo')) w = w.replace(/LL/g, 'Y');
  return w;
}

module.exports = { code: 'es', abbreviations, letterNames, indicators, linkWords, phoneticKey };
