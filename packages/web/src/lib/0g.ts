import { Batcher, getFlowContract, Indexer, ZgFile } from '@0gfoundation/0g-ts-sdk'
import { ethers } from 'ethers'

const RPC_URL = 'https://evmrpc-testnet.0g.ai'
const INDEXER_RPC = 'https://indexer-storage-testnet-turbo.0g.ai'

const provider = new ethers.JsonRpcProvider(RPC_URL)
const signer = new ethers.Wallet(process.env.PRIVATE_KEY!, provider)
const indexer = new Indexer(INDEXER_RPC)

async function uploadFile(filePath: string) {
    const file = await ZgFile.fromFilePath(filePath);

    // Must call merkleTree() before upload — populates internal state
    const [tree, treeErr] = await file.merkleTree();
    if (treeErr !== null) throw new Error(`Merkle tree error: ${treeErr}`);

    console.log("Root Hash:", tree?.rootHash());

    const [tx, uploadErr] = await indexer.upload(file, RPC_URL, signer);
    if (uploadErr !== null) throw new Error(`Upload error: ${uploadErr}`);

    await file.close(); // Always close when done

    // Handle both single and fragmented (>4GB) responses
    if ('rootHash' in tx) {
        return { rootHash: tx.rootHash, txHash: tx.txHash };
    } else {
        return { rootHashes: tx.rootHashes, txHashes: tx.txHashes };
    }
}

async function downloadFromIndexer(rootHash: string, outputPath: string) {
    // with proof = true enables merkle proof verification
    const err = await indexer.download(rootHash, outputPath, true);
    if (err !== null) {
        throw new Error(`Download error: ${err}`);
    }
    console.log("Download successful!");
}

// const kvNode = "http://178.238.236.119:6789";

// async function uploadToKV(streamId: string, key: string, value: string) {
//     const [nodes, err] = await indexer.selectNodes(1);
//     if (err !== null) {
//         throw new Error(`Error selecting nodes: ${err}`);
//     }

//     const batcher = new Batcher(1, nodes, getFlowContract(), RPC_URL);

// }