// Cycle 8 chain ids, per CCP deployment of the new modular contracts (evefrontier/world-contracts deployments/*/world.json).
// All of them run on Sui TESTNET (chain 4c78adac), "live" included, until CCP moves live to mainnet (PR 367, 2026-12-09).
// Pick one with ?c8=live|ptu|test (remembered in localStorage "c8:env"). Default: live once its ids are filled, else ptu.
// At launch: copy deployments/live/world.json packages + sharedObjects into LIVE below and set its tenant. Notes: c8-reference/C8-NOTES.md.

const LIVE = {   // release 1.1.27 published 2026-12-14, upgraded to 1.1.31 on 2026-12-16 (deployments/live/world.json), read 2026-12-15; Sui testnet
  packages: {
    core: "0x69391a9f041505d76bca1377f013a71c3330512925a2ba8b66585cd459a63c68",
    character: "0xb7e1d0005ca7a53bb38ed60070738dd03372440c4e0a09d43987e7dc46349c12",
    metadata: "0x2feb4f4e7ddadb053c445426e5104d2482b64f2f8b3803c914cf4974da3b0254",
    creation: "0xb62f90d0907fc4a76d94b8ff3446ef17f44a203663c6d85945ed54d628042281",
    variant: "0x36c569fed82d786c3fe6edc31e85252df8d6ac585da471f86c2a2b04aeaafc4f",
    power: "0x83d87ac49045b7a439fb03ea9453bbfa75b783a733a13ae90145fed943e2c72f",
    inventory: "0x08f6ccd3c9759f6982d9275d4300315f4d3daf58db106435efb344498b5da53d",
    generic_module: "0xb97572a176f61aee470d4bd663b90ff5e81e1c3992a36d62f0aca70597661837",
    killmail: "0x28b3e4df4b981306ca71d4553987ec59fa528c24061ceb53bcaeb86ac4efc6a6",
    currency: "0x6650288590f434ffcd4d12b00486980cfd686d70da31c72e115847b199dea363",
  },
  shared: {
    objectRegistry: "0x38c29224449f6ddac6ea6c0d0680ebb318c4c373daeb25d6847e9c366f0e2ac8",
    adminAcl: "0x88314f99190dcee8998b261ff2d1668bd1af379d10f684bbfe61e9517a73d2eb",
    variantRegistry: "0xe37bdab5d996f480644671c70340974523d0b8e8ac2505611904afeab0feb072",
    killmailRegistry: "0x638079777acca86502e0f0e64c96a01e03b366e2da40b148d4e8370333ef93ca",
    eveCurrency: "0x9edcd6fb4c430845ff1309edffbd5f20b15e67855f153713678b862bfd169434",
  },
  tenant: "stillness",   // from live EntityCreated keys 2026-12-15
  // Upgraded by CCP to release 1.1.31 on 2026-12-16 (every package version 2). The ids above stay the ORIGINAL ids:
  // types and events keep them for good. Calls go to the newest code here (re-read from deployments/live/world.json).
  calls: {
    core: "0x229a60f49a128e566b5a9b38de03cb5509a7affac5a4807854f0555e5f0c421f",
    character: "0x71610402423d68b6ae2a6ac42acbafeddb5b39feb59663b3223e83d2b9fde710",
    metadata: "0x06fef82b2ea3805244db8d36345bc765aa77dbd5929b556b42b29abba6a91c17",
    creation: "0x93375adfa778e1a85bf752b6a82980489dfd34475839060e14764bcacb06bbb8",
    variant: "0xff08d0138afc5ca4eaae8f0b100bb917c8acc8aad81a62f8a96f1018997a1b17",
    power: "0xca40c5f12024dc2e0328888a2ab45d5ebfe613299d34cad15d8e52449ccefda9",
    inventory: "0x288461f0e286dd917213633966543fa2bf7fe0946e81807b3f1a192b982afe41",
    generic_module: "0x2584505e923d0fe754b908132e26f25b64c0d74c1f377900b1c73ee11c3d2b21",
    killmail: "0x0eca57223767c8b876ca324a33658977e163c039995dc29f07d7e9a982338cf2",
    currency: "0x6650288590f434ffcd4d12b00486980cfd686d70da31c72e115847b199dea363",
  },
  eve: "0x6650288590f434ffcd4d12b00486980cfd686d70da31c72e115847b199dea363::EVE::EVE",
};

const PTU = {    // release 1.1.26, read 2026-12-14; busiest test deployment (tenant liminality)
  packages: {
    core: "0x1bb624df01335e1018222904685fed042ebb71c1851584f631ff8f570997760e",
    character: "0x181191ce2a8c3a004acce3bef5fde5d2b81427d0bead57c802cf91ee89581a0b",
    metadata: "0x169720e92e3f0e240241008d71dc93816365ade81497ae180335a53ed49f9381",
    creation: "0x7d0bfdb959ea48d4526381588a270acb6fc4da9f41eed8a34ac2e37d0b277b2c",
    variant: "0x9cd52472a40b233f5e3c8b82861fe764a83ed96e3f9b6e63724e653f25c45f4e",
    power: "0x8ac9118e07d21b396ea4babad219285bc4c733ef3634620dc9fbf39f0a43e8c1",
    inventory: "0xc686a190b3ff539ee365c6c69e2ae0ad2d5753bbe959eccf683a5740e981d39c",
    generic_module: "0x03b264ec8a1892b380a588e06ade8f1423e5a6f312ed307148751a5fb28f7464",
    killmail: "0xb73210da8aeeb9af73fa0e356c53014d797e287c76a0f126301e8adf4410694a",
  },
  shared: {
    objectRegistry: "0x3be4fdbcf700014dcae28219a17f311fa3d1ca20a414ca55a792dfa16f3200a6",
    adminAcl: "0xf1e89d8fa6b5edd87f1348c993a25130469e1f7b7c9a951ce6ecbb4acb8df506",
    variantRegistry: "0x091afff65d04a43442b4f07a228623f71bcecdfebe6b496ba29da349e7511fc6",
    killmailRegistry: "0x3ed64530ac593fa0e5858c91e4afd29d738dfcc7de7a5d88c7637200918bb297",
  },
  tenant: "liminality",
};

const TEST = {   // release 1.1.26, read 2026-12-14 (replaced the 2026-12-06 ids); tenants tetra + tesseract
  packages: {
    core: "0x166726fbe5f17c9aee617da7f6f62ad9c384cb48133f473742fa4f4aac533e7b",
    character: "0xb8c0a1cb870dd866a4dd48f962780a3550b6f6589cc7e3865bf87464ba9c48f9",
    metadata: "0xf24434615958a6e13889eb162274193466d10e57c43ed20cbe41048534574104",
    creation: "0xeb213e2031dfeacd99d6faf423e5e59a1ae999fc4c8d681162149499baec055a",
    variant: "0x600c4e565c5ce204f13becff114d4c59a8013182f72ba323a48a25543021ec16",
    power: "0xd3773d7c47e821e77d38c9eaa2f69912153596d03407bcabfe149f412b2ce4eb",
    inventory: "0x13e80d1cca248905909931c6e25484edbcc0bacd0ba4b81c0c60500e705211e8",
    generic_module: "0xcd39f8979c7cd9d2f77d280e9487a10f1c9a1a1233612baf59d0bd3389049a66",
    killmail: "0xb8a9d6955c37c8ced7c56b5f2d163f4cca44f0a0af83d3aa7eb1b8d57de4c3e1",
  },
  shared: {
    objectRegistry: "0x1268311e720c8b611cf54af07f2c68219d3d932ec101b4e522cf02ab835b32c1",
    adminAcl: "0xc3cd9c19e538204fe44d90e406431004418bfdc181a93d78c02021c358412cab",
    variantRegistry: "0x3ce0ed4641dc635253ab8d338124122254952da9139726959e361b3ef855a748",
    killmailRegistry: "0xc8e48117892c02d5bf90beec36dc2bff1ae892fed1043066ca831f625e9bf7ee",
  },
  tenant: "tetra",
};

const ENVS = { live: LIVE, ptu: PTU, test: TEST };
const liveReady = !!LIVE.packages.core;
function pick() {
  try {
    const q = new URLSearchParams(location.search).get("c8");
    if (q && ENVS[q]) { localStorage.setItem("c8:env", q); return q; }
    const s = localStorage.getItem("c8:env");
    if (s && ENVS[s] && (s !== "live" || liveReady)) return s;
  } catch { /* no window (node checks) */ }
  return liveReady ? "live" : "ptu";
}
const env = pick();

export const C8 = {
  env,
  liveReady,
  ...ENVS[env],
  // Our own C8 package (our market package). Empty until published; the hub shows demo data. One per CCP env.
  ours: { market: ({ live: "0xdbae474de03a1a6e5594c02da1dc9180ffe566a0c2ecc5df6372cf06f5dc0e9a", ptu: "", test: "" })[env] },   // live published 2026-12-15, tx 3YzKswbM…GNXw
};
