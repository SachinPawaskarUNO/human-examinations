import assert from 'node:assert/strict';
import {test} from 'node:test';
import {zipFiles} from '../../resources/js/zipFile.js';

// Reads each file back out of the zip, the way an unzip tool would.
function unzip(buffer) {
    const view = new DataView(buffer);
    const end = buffer.byteLength - 22;
    const files = [];
    let at = view.getUint32(end + 16, true);
    for (let i = 0; i < view.getUint16(end + 10, true); i++) {
        const nameLength = view.getUint16(at + 28, true);
        const size = view.getUint32(at + 24, true);
        const start = view.getUint32(at + 42, true) + 30 + nameLength;
        files.push({
            name: new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength)),
            content: new TextDecoder().decode(new Uint8Array(buffer, start, size)),
            checksum: view.getUint32(at + 16, true),
        });
        at += 46 + nameLength;
    }
    return files;
}

test('the zip holds every file with its name and contents', async () => {
    const zip = await zipFiles([
        {name: 'human-examination-body-front.png', content: new Blob(['front'])},
        {name: 'human-examination-body-back.png', content: new Blob(['123456789'])},
    ]);
    const files = unzip(await zip.arrayBuffer());

    assert.equal(zip.type, 'application/zip');
    assert.deepEqual(files.map(({name, content}) => [name, content]), [
        ['human-examination-body-front.png', 'front'],
        ['human-examination-body-back.png', '123456789'],
    ]);
    // Every CRC-32 implementation must give this value for "123456789".
    assert.equal(files[1].checksum, 0xCBF43926);
});
