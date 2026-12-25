/**
 * ABDEep -- js/i18n/es.js
 * Diccionario ES de capa 2, fusionado sobre SHARED_ES del paquete compartido.
 */

import { SHARED_ES, deepMergeLocales } from '@abdsynths/shared/i18n';

const abdeepEs = {
  navbar: {
    file: 'Archivo',
    edit: 'Editar',
    mode: 'Modo',
    view: 'Ver',
    help: 'Ayuda',
    newPatch: 'Nuevo parche',
    bankManager: 'Gestor de bancos...',
    dumpMidi: 'Volcado MIDI...',
    save: 'Guardar parche',
    saveAs: 'Guardar parche como...',
    copyPreset: 'Copiar preset',
    pastePreset: 'Pegar preset',
    undo: 'Deshacer',
    redo: 'Rehacer',
    midiLearn: 'Aprendizaje MIDI',
    settings: 'Ajustes...',
    modePro: 'AbyssMind Pro (Web y HW)',
    modeStandalone: 'DM12 Web Standalone (WASM)',
    modeController: 'Controlador DM12 HW',
    polyphony: 'Polifonia',
    poly: 'Poly',
    mono: 'Mono',
    unison: 'Unison-{n}',
    theme: 'Tema',
    togglePolarity: 'Alternar claro / oscuro',
    language: 'Idioma',
    spanish: 'Espanol (ES)',
    english: 'English (EN)',
    debugUnison: 'Depurar apilado de unison...',
    calibrationLab: 'Diagnostico de calibracion...',
    sysexInspector: 'Inspector SysEx en vivo...',
    oscilloscope: 'Osciloscopio y espectro...',
    shortcuts: 'Atajos de teclado',
    documentation: 'Documentacion / Guia de usuario',
    checkUpdates: 'Buscar actualizaciones...',
    about: 'Acerca de ABD Eep...',
  },
  settings: {
    badge: 'AJUSTES',
    title: 'Ajustes de audio y MIDI',
    close: 'Cerrar',
    localeLabel: 'Idioma',
    schemeLabel: 'Apariencia',
    themeLabel: 'Familia de tema',
  },
  notices: {
    workspaceDirSaved: 'Directorio de trabajo guardado: {dir}',
    banksRootSaved: 'Carpeta de bancos guardada: {dir}',
    banksRootUnavailable: 'No hay selector de carpetas disponible. Instala el host nativo o usa un navegador compatible.',
    audioUnavailable: 'El host no expone configuracion de audio; se usan valores por defecto.',
  },
};

export const es = deepMergeLocales(SHARED_ES, abdeepEs);
