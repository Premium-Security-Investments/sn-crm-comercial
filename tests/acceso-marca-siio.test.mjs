import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularMarcasSiio, esPerfilConPoder } from '../verticales/acceso/marca-siio.js';

test('con poder: solo el administrador del SIIO', () => {
  assert.equal(esPerfilConPoder('admin'), true);
  for (const rol of ['gerencia', 'director', 'comercial', 'colaborador', 'consulta', '', null]) assert.equal(esPerfilConPoder(rol), false);
});

test('calcular: activo, activo con poder, inactivo', () => {
  assert.deepEqual(calcularMarcasSiio({}, { activo: true, poder: false }), { marcas: { siio: true }, cambio: true });
  assert.deepEqual(calcularMarcasSiio({}, { activo: true, poder: true }), { marcas: { siio: true, siio_poder: true }, cambio: true });
  assert.deepEqual(calcularMarcasSiio({ siio: true }, { activo: false, poder: true }), { marcas: {}, cambio: true });
});

test('calcular: poder sin activo no marca nada', () => {
  assert.deepEqual(calcularMarcasSiio({}, { activo: false, poder: true }), { marcas: {}, cambio: false });
});

test('calcular: respeta otras marcas y detecta «sin cambio» sin importar el orden', () => {
  assert.deepEqual(calcularMarcasSiio({ z: 1, siio: true }, { activo: true, poder: false }), { marcas: { siio: true, z: 1 }, cambio: false });
  assert.deepEqual(calcularMarcasSiio('basura', { activo: true, poder: false }).marcas, { siio: true });
});

test('calcular: no deja pasar del límite de 1000 bytes del directorio', () => {
  assert.throws(() => calcularMarcasSiio({ grande: 'x'.repeat(1000) }, { activo: true, poder: false }), e => e.code === 'marcas_demasiado_grandes');
});
