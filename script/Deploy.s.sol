// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../src/FundVault.sol";
import "../src/NAVOracle.sol";
import "../src/VaultFactory.sol";
import "../test/FundVault.t.sol"; // re-uses MockUSDC

contract Deploy is Script {
    // Chainlink Base Sepolia constants
    address constant FUNCTIONS_ROUTER  = 0xf9B8fc078197181C841c296C876945aaa425B278;
    bytes32 constant DON_ID            = 0x66756e2d626173652d7365706f6c69612d310000000000000000000000000000; // "fun-base-sepolia-1"

    // JS source: fetches auditor-signed NAV from the mock API
    // In production, replace with your hosted API URL
    string constant JS_SOURCE =
        "const res = await Functions.makeHttpRequest({"
        "  url: secrets.NAV_API_URL || 'https://your-frontend.vercel.app/api/nav-attestation',"
        "  method: 'GET'"
        "});"
        "if (res.error) throw new Error('API request failed');"
        "const { nav, timestamp, nonce, sig } = res.data;"
        "return Functions.encodeAbiParameters("
        "  ['uint256','uint256','uint256','bytes'],"
        "  [BigInt(nav), BigInt(timestamp), BigInt(nonce), sig]"
        ");";

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer    = vm.addr(deployerKey);

        uint256 maxStaleness   = vm.envOr("MAX_NAV_STALENESS", uint256(30 minutes));
        uint64  subscriptionId = uint64(vm.envOr("CHAINLINK_SUB_ID", uint256(0)));
        uint32  gasLimit       = uint32(vm.envOr("CHAINLINK_GAS_LIMIT", uint256(300_000)));
        uint256 reqInterval    = vm.envOr("NAV_REQUEST_INTERVAL", uint256(1 hours));

        vm.startBroadcast(deployerKey);

        // 1. Deploy mock USDC (6 decimals)
        MockUSDC usdc = new MockUSDC();
        usdc.mint(deployer, 1_000_000 * 1e6);

        // 2. Deploy factory and vault
        VaultFactory factory = new VaultFactory();
        address vaultAddr = factory.deployVault(
            address(usdc),
            "ABRAND Fund1 Vehicle1",
            "ABR-F1V1",
            1e6,          // initialNav = $1.00
            maxStaleness
        );
        FundVault vault = FundVault(vaultAddr);

        // 3. Deploy NAVOracle
        NAVOracle oracle = new NAVOracle(
            FUNCTIONS_ROUTER,
            vaultAddr,
            subscriptionId,
            gasLimit,
            DON_ID,
            reqInterval,
            JS_SOURCE
        );

        // 4. Grant oracle NAV_UPDATER_ROLE on the vault
        vault.grantRole(vault.NAV_UPDATER_ROLE(), address(oracle));

        // 5. Add deployer as initial auditor on the oracle (for demo)
        //    In production: replace with a real auditor EOA
        oracle.addAuditor(deployer);

        vm.stopBroadcast();

        console.log("=== ABRAND Deployment ===");
        console.log("Deployer:         ", deployer);
        console.log("MockUSDC:         ", address(usdc));
        console.log("Factory:          ", address(factory));
        console.log("Vault (F1V1):     ", vaultAddr);
        console.log("NAVOracle:        ", address(oracle));
        console.log("Max staleness:    ", maxStaleness, "seconds");
        console.log("Chainlink sub ID: ", subscriptionId);
        console.log("==========================");
        console.log("Next steps:");
        console.log("  1. Copy vault address to .env.local NEXT_PUBLIC_VAULT_ADDRESS");
        console.log("  2. Add oracle address to Chainlink Automation upkeep");
        console.log("  3. Fund Chainlink subscription with LINK");
        console.log("==========================");
    }
}
