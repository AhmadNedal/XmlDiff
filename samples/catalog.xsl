<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" indent="yes"/>
  <xsl:template match="/catalog">
    <html>
      <head>
        <style>
          body { font-family: system-ui, sans-serif; margin: 28px; color: #1c2333; }
          h2 { font-size: 16px; margin: 24px 0 8px; color: #3a4a6b; }
          table { border-collapse: collapse; width: 100%; }
          th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e4e8ef; }
          .out { color: #c0392b; font-weight: 600; }
        </style>
      </head>
      <body>
        <h1><xsl:value-of select="@store"/></h1>
        <p>Version <xsl:value-of select="@version"/>, <xsl:value-of select="count(//product)"/> products</p>
        <xsl:for-each select="category">
          <h2><xsl:value-of select="@title"/></h2>
          <table>
            <tr><th>SKU</th><th>Name</th><th>Price</th><th>Stock</th></tr>
            <xsl:for-each select="product">
              <xsl:sort select="price" data-type="number" order="descending"/>
              <tr>
                <td><xsl:value-of select="@sku"/></td>
                <td><xsl:value-of select="name"/></td>
                <td><xsl:value-of select="price"/> <xsl:text> </xsl:text><xsl:value-of select="price/@currency"/></td>
                <td>
                  <xsl:choose>
                    <xsl:when test="stock = 0"><span class="out">Out of stock</span></xsl:when>
                    <xsl:otherwise><xsl:value-of select="stock"/></xsl:otherwise>
                  </xsl:choose>
                </td>
              </tr>
            </xsl:for-each>
          </table>
        </xsl:for-each>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
