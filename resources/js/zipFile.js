// Builds a .zip for the PNGs
const crcTable = Array.from({length: 256}, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
});

function crc32(data) {
    let crc = 0xFFFFFFFF;
    for (const byte of data) crc = crcTable[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Fields are [value, byte width], written little-endian as the zip format requires.
function bytes(fields) {
    const view = new DataView(new ArrayBuffer(fields.reduce((size, [, width]) => size + width, 0)));
    let at = 0;
    for (const [value, width] of fields) {
        if (width === 4) view.setUint32(at, value, true); else view.setUint16(at, value, true);
        at += width;
    }
    return new Uint8Array(view.buffer);
}

// files: [{name, content: Blob}]
export async function zipFiles(files, date = new Date()) {
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
    const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
    const entries = [], directory = [];
    let offset = 0;

    for (const {name, content} of files) {
        const data = new Uint8Array(await content.arrayBuffer());
        const fileName = new TextEncoder().encode(name);
        const crc = crc32(data);
        // Version 2.0, UTF-8 names, stored (no compression).
        const shared = [[20, 2], [0x0800, 2], [0, 2], [time, 2], [day, 2], [crc, 4], [data.length, 4], [data.length, 4], [fileName.length, 2], [0, 2]];

        entries.push(bytes([[0x04034B50, 4], ...shared]), fileName, data);
        directory.push(bytes([[0x02014B50, 4], [20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]), fileName);
        offset += 30 + fileName.length + data.length;
    }

    const directorySize = directory.reduce((size, part) => size + part.length, 0);
    const end = bytes([[0x06054B50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [directorySize, 4], [offset, 4], [0, 2]]);

    return new Blob([...entries, ...directory, end], {type: 'application/zip'});
}
