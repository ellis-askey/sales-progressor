/** @jest-environment node */
import type { Session } from "next-auth";
import type { FilingConnection } from "@/lib/integrations/mail/checked-sync";
import { runCheckedSync } from "@/lib/integrations/mail/checked-sync";
import { FilingAccessChanged, type FilingControl } from "@/lib/integrations/mail/operation";
import { syncImapMailbox } from "@/lib/integrations/imap/sync";
import { syncOutlookMailbox } from "@/lib/integrations/outlook/sync";

const mockImapFind=jest.fn(),mockOutlookFind=jest.fn(),mockSync=jest.fn(),mockUpdate=jest.fn();
const mockFetch=jest.fn(),mockFolders=jest.fn();
jest.mock("@/lib/prisma",()=>({prisma:{
  outlookConnection:{findFirstOrThrow:(x:unknown)=>mockOutlookFind(x),update:(x:unknown)=>mockUpdate(x)},
  imapConnection:{findFirstOrThrow:(x:unknown)=>mockImapFind(x),update:(x:unknown)=>mockUpdate(x)},
}}));
jest.mock("@/lib/security/token-crypto",()=>({decryptSecret:()=>"synthetic"}));
jest.mock("@/lib/integrations/mail/ingest",()=>({runMailboxSync:(x:unknown)=>mockSync(x)}));
jest.mock("@/lib/integrations/mail/match",()=>({buildFolderHints:()=>new Map(),looksLikePropertyFolder:()=>false}));
jest.mock("@/lib/integrations/imap/client",()=>({fetchImapMessages:()=>mockFetch()}));
jest.mock("@/lib/security/access-scope",()=>({getMailboxFilingScope:()=>({kind:"agency",agencyIds:["a"]})}));
jest.mock("@/lib/integrations/outlook/config",()=>({isOutlookConfigured:()=>true,
  listMailFolders:()=>mockFolders(),fetchFolderMessagesSince:()=>[],OutlookAuthError:class extends Error {},
}));

const session={user:{id:"member",role:"negotiator",agencyId:"a"}} as Session;
const scope:FilingControl["scope"]={kind:"agency",agencyIds:["a"],mcpFile:{id:"member",owners:[]}};
const authorize=jest.fn();
const control={scope,authorize};
const connection:FilingConnection={id:"inbox",email:"test@fiction.example",userId:"member",agencyId:null,updatedAt:new Date(),provider:"imap"};
const imap={...connection,host:"server.invalid",secure:true,port:993,encryptedPassword:"synthetic"};
const outlook={...connection,tokenExpiresAt:new Date(Date.now()+86400000),accessToken:"synthetic",refreshToken:"synthetic",scope:"test"};
const originalSent=process.env.SENT_ITEMS_ENABLED;
afterAll(()=>{if(originalSent===undefined)delete process.env.SENT_ITEMS_ENABLED;else process.env.SENT_ITEMS_ENABLED=originalSent;});

beforeEach(()=>{
  process.env.SENT_ITEMS_ENABLED="false";
  jest.resetAllMocks();
  mockImapFind.mockResolvedValue(imap);
  mockOutlookFind.mockResolvedValue(outlook);
  mockUpdate.mockResolvedValue({});
  mockFolders.mockResolvedValue([{id:"test",displayName:"Inbox"}]);
  mockFetch.mockResolvedValue({messages:[],scannedFolders:["Inbox"]});
  mockSync.mockResolvedValue({checked:5,logged:[{subject:"private"}],alreadyLogged:[{},{}],
    unmatched:[{},{}],folderNames:["hidden"]});
  authorize.mockResolvedValue(undefined);
});

test.each(["imap","outlook"] as const)("%s checks one owner, returns counts only and uses the narrower scope",async provider=>{
  expect(await runCheckedSync({...connection,provider},session,control)).toEqual({checked:5,filed:1,alreadyFiled:2,unmatched:2});
  const lookup=provider==="imap"?mockImapFind:mockOutlookFind;
  expect(lookup.mock.calls[0][0].where).toMatchObject({id:"inbox",userId:"member",agencyId:null,email:connection.email,
    updatedAt:connection.updatedAt,...(provider==="outlook"?{purpose:"filing",needsReconnect:false}:{})});
  expect(mockSync).toHaveBeenCalledTimes(1);
  expect(mockSync.mock.calls[0][0]).toMatchObject({scope,mailboxUserId:"member",control});
  expect(mockUpdate).toHaveBeenCalledTimes(1);
});

test.each(["imap","outlook"] as const)("%s rechecks after fetching and leaves the cursor alone if revoked", async provider=>{
  authorize.mockResolvedValueOnce(undefined);
  if (provider==="outlook") authorize.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined);
  authorize.mockRejectedValue(new FilingAccessChanged());
  await expect(runCheckedSync({...connection,provider},session,control)).rejects.toThrow(FilingAccessChanged);
  expect(mockSync).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
});

test.each(["imap","outlook"] as const)("%s does not move either cursor after a mid-filing revocation", async provider=>{
  process.env.SENT_ITEMS_ENABLED="true";
  mockSync.mockImplementationOnce(async()=>{
    authorize.mockRejectedValue(new FilingAccessChanged());
    return {checked:0,logged:[],alreadyLogged:[],unmatched:[]};
  });
  await expect(runCheckedSync({...connection,provider},session,control)).rejects.toThrow(FilingAccessChanged);
  expect(mockSync).toHaveBeenCalledTimes(1);
  expect(mockUpdate).not.toHaveBeenCalled();
});

test("a different person or a client pin cannot select the mailbox",async()=>{
  await expect(runCheckedSync({...connection,agencyId:"other"},session,control)).rejects.toThrow();
  await expect(runCheckedSync({...connection,userId:"other"},session,control)).rejects.toThrow();
  expect(mockImapFind).not.toHaveBeenCalled();
});

test("no provider retry on a transport failure",async()=>{
  mockFetch.mockRejectedValue(new Error("simulated failure"));
  await expect(runCheckedSync(connection,session,control)).rejects.toThrow("simulated failure");
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(mockSync).not.toHaveBeenCalled();
});

test("the native sync call signatures still use TSP session scope",async()=>{
  await syncImapMailbox(imap,session);
  await syncOutlookMailbox(outlook,session);
  expect(mockSync).toHaveBeenCalledTimes(2);
  for(const [opts] of mockSync.mock.calls) expect(opts.scope).toEqual({kind:"agency",agencyIds:["a"]});
});
