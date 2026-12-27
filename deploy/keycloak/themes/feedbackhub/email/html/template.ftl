<#--
  The frame of every HTML email of Keycloak: the name of the board on the blue band, the text on paper.
  Mail programs drop stylesheets, web fonts and pictures from other servers, so each style is in its tag.
  The colours are the light tokens of docs/design/prototype.html: --band, --wash, --paper, --line, --ink, --blue.
-->
<#macro emailLayout>
<#-- Keycloak's text, as its own template made it. Its paragraphs and links only get a style. -->
<#assign text><#nested></#assign>
<#assign paragraph = '<p style="margin:0 0 16px;">'>
<#assign button = '<a style="display:inline-block;padding:12px 22px;border-radius:10px;background-color:#2a3cff;color:#ffffff;font-weight:bold;text-decoration:none;" '>
<html lang="${locale.language}" dir="${(ltr)?then('ltr','rtl')}">
<body style="margin:0;padding:0;background-color:#f1f2ff;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f1f2ff;">
<tr>
<td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;border-collapse:separate;border:1px solid #dcdff6;border-radius:22px;background-color:#ffffff;">
<tr>
<td style="padding:20px 32px;border-radius:21px 21px 0 0;background-color:#2a3cff;color:#ffffff;font-family:'Trebuchet MS',system-ui,sans-serif;font-size:22px;font-weight:bold;line-height:1.2;">${realmName}</td>
</tr>
<tr>
<td style="padding:32px 32px 16px;color:#12143a;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:16px;line-height:1.55;">
${text?markup_string?replace('<p>', paragraph)?replace('<a ', button)?no_esc}
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>
</#macro>
