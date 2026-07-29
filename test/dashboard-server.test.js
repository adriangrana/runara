const assert = require("node:assert/strict");
const net = require("node:net");

const { sendMessageToDaemon } = require("../dashboard/server");

function listen(server) {
    return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
            server.off("error", reject);
            resolve(server.address().port);
        });
    });
}

function close(server) {
    return new Promise(resolve => server.close(resolve));
}

async function testSplitResponse() {
    const expected = {
        items: Array.from({ length: 20 }, (_, index) => ({
            name: `process-${index}`,
            command: "node app.js --with-a-response-large-enough-to-split"
        }))
    };
    const response = JSON.stringify(expected);

    const server = net.createServer(socket => {
        socket.once("data", () => {
            const middle = Math.floor(response.length / 2);
            socket.write(response.slice(0, middle));
            setTimeout(() => socket.end(response.slice(middle)), 20);
        });
    });

    const port = await listen(server);

    try {
        const actual = await sendMessageToDaemon(
            { type: "list" },
            1000,
            { host: "127.0.0.1", port }
        );
        assert.deepEqual(actual, expected);
    } finally {
        await close(server);
    }
}

async function testTimeout() {
    const server = net.createServer(socket => {
        socket.once("data", () => {
            // Keep the connection open beyond the client's timeout.
        });
    });

    const port = await listen(server);

    try {
        await assert.rejects(
            sendMessageToDaemon(
                { type: "list" },
                30,
                { host: "127.0.0.1", port }
            ),
            /Request timed out/
        );
    } finally {
        await close(server);
    }
}

async function main() {
    await testSplitResponse();
    console.log("ok - accumulates a response split across TCP chunks");

    await testTimeout();
    console.log("ok - rejects requests that exceed their timeout");
}

main().catch(err => {
    console.error(err);
    process.exitCode = 1;
});
