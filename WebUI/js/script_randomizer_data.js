/**
 * @purpose Diccionarios de nombres y helper de generación de parches musicales aleatorios.
 * Extraído de script_randomizer.js (B9d).
 */

const PATCH_NAME_DICTIONARIES = {
    pad: {
        adjectives: ['Velvet', 'Solaris', 'Ether', 'Celestial', 'Starlight', 'Silk', 'Cosmic', 'Aurora', 'Deep', 'Astral', 'Nebula', 'Echoing'],
        nouns: ['Dusk', 'Pad', 'Sea', 'Horizon', 'Breath', 'Drift', 'Tides', 'Glow', 'Sphere', 'Swell', 'Mist', 'Warmth']
    },
    bass: {
        adjectives: ['Deep', 'Acid', 'Warm', 'Neon', 'Solid', 'Reso', 'Midnight', 'Titan', 'Fat', 'Punchy', 'Sub', 'Dark'],
        nouns: ['Sub', 'Bass', 'Low', 'Growl', 'Punch', 'Drive', 'Core', 'Drop', 'Thump', 'Mono', 'Floor', 'Beast']
    },
    lead: {
        adjectives: ['Sync', 'Laser', 'Neon', 'Solar', 'Vapor', 'Quantum', 'Super', 'Crimson', 'Golden', 'Hyper', 'Glitch', 'Blade'],
        nouns: ['Lead', 'Cut', 'Horizon', 'Flare', 'Shimmer', 'Saw', 'Sky', 'Runner', 'Edge', 'Beam', 'Hero', 'Spark']
    },
    brass: {
        adjectives: ['Jupiter', 'Warm', 'Analog', 'Matrix', 'Noble', 'Titan', 'Majestic', 'Vintage', 'Mighty', 'Royal', 'Bright', 'Sonic'],
        nouns: ['Horns', 'Brass', 'Fanfare', 'Poly', 'Section', 'Glory', 'Chord', 'Bite', 'Stab', 'Swell', 'Pulse', 'Power']
    },
    keys: {
        adjectives: ['Vintage', 'Glass', 'Warm', 'Chroma', 'Electric', 'Phase', 'Velvet', 'Bell', 'Crystal', 'Rhodes', 'Tine', 'Dream'],
        nouns: ['Keys', 'Tine', 'Clav', 'Wurly', 'Soul', 'Chime', 'Piano', 'Glow', 'Drop', 'Tone', 'Pluck', 'Bell']
    }
};

function generateMusicalPatchName(archetype) {
    const dict = PATCH_NAME_DICTIONARIES[archetype] || PATCH_NAME_DICTIONARIES.pad;
    const adj = dict.adjectives[Math.floor(Math.random() * dict.adjectives.length)];
    const noun = dict.nouns[Math.floor(Math.random() * dict.nouns.length)];
    let name = `${adj} ${noun}`;
    if (name.length > 16) {
        name = name.substring(0, 16);
    }
    return name;
}

export { PATCH_NAME_DICTIONARIES, generateMusicalPatchName };
