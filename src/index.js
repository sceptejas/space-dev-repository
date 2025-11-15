const express = require('express');
const morgan = require('morgan');
const cors = require('cors');
const path = require('path');
const killPort = require('kill-port');

require('dotenv').config();

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3001;

const checkPort = async (port, maxPort = 65535) => {

    if (port > maxPort) {
        throw new Error("No available ports found");
    }

    try {
        await killPort(port, "tcp");
        await killPort(port, "udp");
        return port;
    } catch (err) {
        return checkPort(port + 1, maxPort);
    }
};

(async () => {
    const safePort = await checkPort(PORT);
    const getPort = (await import('get-port')).default; // dynamic import
    const final_port = await getPort({ port: safePort });

    console.log(`Port ${final_port} is free. Ready to start server.`);

    // Middleware
    app.use(cors({ origin: `http://localhost:${final_port}` }));
    app.use(express.json());
    app.use(morgan('dev'));

    // Routes
    app.use('/api/items', require('./routes/items'));
    app.use('/api/stats', require('./routes/stats'));

    require('./config/dbHandler.js').connect();

    /**
     * @route    GET /api/contractApiTest
     * @desc     Fetches name and balance from the deployed smart contract on Sepolia testnet
     * @author   Assessment Candidate
     * @access   public
     * @param    {Request}  req  - Express request object
     * @param    {Response} res  - Express response object
     * @returns  {JSON}          Returns contract name and balance
     * @throws   500 on contract interaction failure
     *
     * @example
     * // Example request
     * curl http://localhost:3001/api/contractApiTest
     *
     * // Example response
     * {
     *   "success": true,
     *   "contractAddress": "0x1fd3a9d39f946c55da34a87068c085847a6ff810",
     *   "data": {
     *     "name": "Sample Name",
     *     "balance": "1000000000000000000"
     *   }
     * }
     */
    app.get('/api/contractApiTest', async (req, res) => {
        try {
            const { ethers } = require('ethers');
            const contractABI = require('./contract/abi.json');
            
            // Contract details
            const contractAddress = '0x1fd3a9d39f946c55da34a87068c085847a6ff810';
            const rpcUrl = 'wss://sepolia.gateway.tenderly.co';
            
            // Connect to Sepolia testnet
            const provider = new ethers.providers.WebSocketProvider(rpcUrl);
            
            // Create contract instance
            const contract = new ethers.Contract(contractAddress, contractABI, provider);
            
            // Fetch data from contract
            const name = await contract.getName();
            const balance = await contract.getBalance();
            
            // Log to console as required
            console.log('\n=== Smart Contract Data Fetched ===');
            console.log('Contract Address:', contractAddress);
            console.log('Name:', name);
            console.log('Balance (wei):', balance.toString());
            console.log('Balance (ETH):', ethers.utils.formatEther(balance));
            console.log('===================================\n');
            
            // Close the WebSocket connection
            provider.destroy();
            
            // Return response
            res.json({
                success: true,
                contractAddress: contractAddress,
                chainId: '11155111 (Sepolia)',
                data: {
                    name: name,
                    balanceWei: balance.toString(),
                    balanceETH: ethers.utils.formatEther(balance)
                }
            });
            
        } catch (error) {
            console.error('Error fetching contract data:', error.message);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch contract data',
                message: error.message
            });
        }
    });

    // Serve static files in production
    if (process.env.NODE_ENV === 'production') {
        app.use(express.static('client/build'));
        app.get('*', (req, res) => {
            res.sendFile(path.resolve(__dirname, 'client', 'build', 'index.html'));
        });
    }

    // Start server
    app.listen(final_port, () => {
        console.log(`Backend running on http://localhost:${final_port}`);
    });
})();