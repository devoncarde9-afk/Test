import json
import os
from pathlib import Path
import discord
from discord import app_commands
from discord.ext import commands

# Point COOKIE_STORE_PATH to a mounted Fly.io volume (e.g. /data/cookies.json)
# so cookies survive redeploys. Never commit cookies.json to GitHub.
COOKIE_STORE = Path(os.getenv("COOKIE_STORE_PATH", "cookies.json"))


def load_cookies() -> dict[str, str]:
    if not COOKIE_STORE.exists():
        return {}
    return json.loads(COOKIE_STORE.read_text(encoding="utf-8"))


def save_cookies(data: dict[str, str]) -> None:
    COOKIE_STORE.parent.mkdir(parents=True, exist_ok=True)
    COOKIE_STORE.write_text(json.dumps(data, indent=2), encoding="utf-8")


class RobloxAudio(commands.Cog):
    def __init__(self, bot: commands.Bot) -> None:
        self.bot = bot

    @app_commands.command(name="addcookie", description="Save your Roblox cookie for audio uploads")
    @app_commands.describe(cookie="Your Roblox cookie value (stored privately)")
    async def addcookie(self, interaction: discord.Interaction, cookie: str) -> None:
        cookies = load_cookies()
        cookies[str(interaction.user.id)] = cookie.strip()
        save_cookies(cookies)

        await interaction.response.send_message(
            "Cookie saved for your account. Keep it private and avoid committing it to GitHub.",
            ephemeral=True,
        )

    @app_commands.command(name="upload", description="Upload an audio file to Roblox")
    @app_commands.describe(
        file="Audio file to upload",
        title="Asset title",
        description="Optional asset description",
        label="Optional upload label (e.g. test)",
    )
    async def upload(
        self,
        interaction: discord.Interaction,
        file: discord.Attachment,
        title: str,
        description: str | None = None,
        label: str | None = None,
    ) -> None:
        cookies = load_cookies()
        user_cookie = cookies.get(str(interaction.user.id))
        if not user_cookie:
            await interaction.response.send_message(
                "No cookie found for your user ID. Run `/addcookie` first.",
                ephemeral=True,
            )
            return

        await interaction.response.defer()

        raw_bytes = await file.read()
        size_mb = f"{len(raw_bytes) / (1024 * 1024):.2f} MB"

        # --- Replace these placeholders with your upload + audio analysis results ---
        asset_id = "000000000000000"
        status_text = "✅ Approved"
        creator_name = "CreatorName"
        creator_id = "000000000"
        bait_flag = "False"
        sequence = "`Main`"
        duration = "0:00"
        audio_format = "OGG 44.1kHz"
        bitrate = "128 kbps"
        loudness = "-14.0 LUFS"
        peak = "-1.0 dBFS"
        exported_name = f"{Path(file.filename).stem}_export.ogg"
        moderation_state = "`Approved` (5 checks)"
        # ---------------------------------------------------------------------------

        embed = discord.Embed(
            title=title,
            description=description or "*No description*",
            color=discord.Color.from_str("#2ECC71"),
        )

        embed.add_field(name="ID", value=f"`{asset_id}`", inline=True)
        embed.add_field(name="Status", value=status_text, inline=True)
        embed.add_field(name="Creator", value=f"{creator_name} (`{creator_id}`)", inline=True)

        embed.add_field(name="bait", value=bait_flag, inline=True)
        embed.add_field(name="Sequence", value=sequence, inline=True)
        embed.add_field(name="Duration", value=duration, inline=True)

        embed.add_field(name="Size", value=size_mb, inline=True)
        embed.add_field(name="Format", value=audio_format, inline=True)
        embed.add_field(name="Bitrate", value=bitrate, inline=True)

        embed.add_field(name="Loudness", value=loudness, inline=True)
        embed.add_field(name="Peak", value=peak, inline=True)
        embed.add_field(name="Exported OGG", value=f"`{exported_name}`", inline=True)

        embed.add_field(name="Moderation State", value=moderation_state, inline=False)

        footer_prefix = f"Uploaded via label: {label} • " if label else ""
        timestamp = interaction.created_at.strftime("%I:%M %p").lstrip("0")
        embed.set_footer(text=f"{footer_prefix}{timestamp}")

        view = discord.ui.View()
        view.add_item(
            discord.ui.Button(
                label="Creator Hub",
                url="https://create.roblox.com/dashboard/creations",
            )
        )

        await interaction.followup.send(embed=embed, view=view)


async def setup(bot: commands.Bot) -> None:
    await bot.add_cog(RobloxAudio(bot))