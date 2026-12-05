function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=120",
    },
  });
}

export default async function handler(req) {
  const url = new URL(req.url);
  const username = (url.searchParams.get("username") || "").trim();

  if (!username) {
    return json({ error: "Username Roblox wajib diisi." }, 400);
  }

  try {
    const userRes = await fetch("https://users.roblox.com/v1/usernames/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        usernames: [username],
        excludeBannedUsers: false,
      }),
    });

    if (!userRes.ok) {
      return json({ error: "Gagal menghubungi server Roblox." }, 502);
    }

    const userData = await userRes.json();
    const user = userData?.data?.[0];
    if (!user) {
      return json({ error: "Username Roblox tidak ditemukan." }, 404);
    }

    let imageUrl = "";
    const thumbRes = await fetch(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${user.id}&size=150x150&format=Png&isCircular=false`
    );
    if (thumbRes.ok) {
      const thumbData = await thumbRes.json();
      imageUrl = thumbData?.data?.[0]?.imageUrl || "";
    }

    return json({
      id: user.id,
      name: user.name,
      displayName: user.displayName,
      imageUrl,
    });
  } catch (err) {
    console.error("Roblox user lookup error:", err);
    return json(
      { error: "Terjadi kesalahan saat mencari akun Roblox." },
      500
    );
  }
}
