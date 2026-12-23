import json
import os
from pathlib import Path
import discord
from discord import app_commands
from discord.ext import commands

COOKIE_FILE = Path(os.getenv("COOKIE_STORE_PATH", "cookies.json"))


def load_cookies() -> dict[str, str]:
    if not COOKIE_FILE.exists():
        return {}
    return json.loads(COOKIE_FILE.read_text(encoding="utf-8"))


def save_cookies(cookies: dict[str, str]) -> None:
    COOKIE_FILE.parent.mkdir(parents=True, exist_ok=True)
    COOKIE_FILE.write_text(json.dumps(cookies, indent=2), encoding="utf-8")


def get_user_cookie(user_id: int | str) -> str | None:
    return load_cookies().get(str(user_id))


class AddCookieCog(commands.Cog):
    def __init__(self, bot: commands.Bot) -> None:
        self.bot = bot

    @app_commands.command(name="addcookie", description="Save your Roblox cookie for audio uploads")
    @app_commands.describe(cookie="Your .ROBLOSECURITY cookie value")
    async def addcookie(self, interaction: discord.Interaction, cookie: str) -> None:
        cleaned = cookie.strip()
        if not cleaned:
            await interaction.response.send_message(
                "Please provide a valid cookie value.",
                ephemeral=True,
            )
            return

        cookies = load_cookies()
        cookies[str(interaction.user.id)] = cleaned
        save_cookies(cookies)

        await interaction.response.send_message(
            "Saved your cookie privately. It will now be used when you run `/upload`.",
            ephemeral=True,
        )


async def setup(bot: commands.Bot) -> None:
    await bot.add_cog(AddCookieCog(bot))