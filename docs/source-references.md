# Compatibility references

The imported-game data-directory selection in `src/main/services/instances.ts` consults PCL 2.12.7.3's saved per-version preferences for interoperability. Reference supplied by the user: `D:\下载\PCL-2.12.7.3.zip`, `Modules/Minecraft/ModMinecraft.vb` (`PathIndie`) and `Settings.vb` (per-version `PCL/Setup.ini` storage). `VersionArgumentIndieV2` explicitly selects isolated/shared data; legacy values 1/2 have the same meanings.

This is a small independently implemented TypeScript compatibility rule. No VB implementation, branding, or binary was copied. Existing PCL settings and game files are read only; this launcher stores manual mapping overrides in its own instance registry.
