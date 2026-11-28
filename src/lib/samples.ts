export const sampleA = `<?xml version="1.0" encoding="UTF-8"?>
<order id="SO-10482" status="pending" currency="USD">
  <customer id="C-221">
    <name>Lina Haddad</name>
    <email>lina@example.com</email>
    <address type="shipping">
      <street>14 Rainbow St</street>
      <city>Amman</city>
      <country>JO</country>
    </address>
  </customer>
  <!-- line items -->
  <items>
    <item id="1" sku="KB-01" qty="1">
      <title>Mechanical keyboard</title>
      <price>89.00</price>
    </item>
    <item id="2" sku="MS-07" qty="2">
      <title>Wireless mouse</title>
      <price>24.50</price>
    </item>
    <item id="3" sku="CB-12" qty="3">
      <title>USB-C cable</title>
      <price>7.90</price>
    </item>
  </items>
  <total>161.70</total>
</order>`

export const sampleB = `<?xml version="1.0" encoding="UTF-8"?>
<order currency="USD" id="SO-10482" status="confirmed">
  <customer id="C-221">
    <name>Lina Haddad</name>
    <email>lina.haddad@example.com</email>
    <phone>+962 7 9555 0142</phone>
    <address type="shipping">
      <street>14 Rainbow Street</street>
      <city>Amman</city>
      <country>JO</country>
    </address>
  </customer>
  <!-- line items -->
  <items>
    <item id="1" sku="KB-01" qty="1">
      <title>Mechanical keyboard</title>
      <price>79.00</price>
    </item>
    <item id="2" sku="MS-07" qty="1">
      <title>Wireless mouse</title>
      <price>24.50</price>
    </item>
    <item id="4" sku="HD-03" qty="1">
      <title>USB-C hub</title>
      <price>32.00</price>
    </item>
  </items>
  <shipping method="express">12.00</shipping>
  <total>147.50</total>
</order>`

export const sampleXslt = `<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" indent="yes"/>

  <xsl:template match="/order">
    <html>
      <head>
        <style>
          body { font-family: system-ui, sans-serif; padding: 24px; color: #1d2433; }
          h1 { font-size: 20px; margin: 0 0 4px; }
          p { color: #5b6578; margin: 0 0 16px; }
          table { border-collapse: collapse; width: 100%; }
          th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e3e7ee; }
          td.n { text-align: right; font-variant-numeric: tabular-nums; }
        </style>
      </head>
      <body>
        <h1>Order <xsl:value-of select="@id"/></h1>
        <p><xsl:value-of select="customer/name"/> · <xsl:value-of select="@status"/></p>
        <table>
          <tr><th>SKU</th><th>Item</th><th>Qty</th><th>Price</th></tr>
          <xsl:for-each select="items/item">
            <tr>
              <td><xsl:value-of select="@sku"/></td>
              <td><xsl:value-of select="title"/></td>
              <td class="n"><xsl:value-of select="@qty"/></td>
              <td class="n"><xsl:value-of select="price"/></td>
            </tr>
          </xsl:for-each>
        </table>
        <p style="margin-top:16px">Total: <strong><xsl:value-of select="total"/></strong></p>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>`

export const sampleXsd = `<?xml version="1.0" encoding="UTF-8"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" elementFormDefault="qualified">
  <xs:element name="order">
    <xs:complexType>
      <xs:sequence>
        <xs:element name="customer" type="Customer"/>
        <xs:element name="items">
          <xs:complexType>
            <xs:sequence>
              <xs:element name="item" type="Item" maxOccurs="unbounded"/>
            </xs:sequence>
          </xs:complexType>
        </xs:element>
        <xs:element name="total" type="xs:decimal"/>
      </xs:sequence>
      <xs:attribute name="id" type="xs:string" use="required"/>
      <xs:attribute name="status" type="Status" use="required"/>
      <xs:attribute name="currency" type="xs:string"/>
    </xs:complexType>
  </xs:element>

  <xs:simpleType name="Status">
    <xs:restriction base="xs:string">
      <xs:enumeration value="pending"/>
      <xs:enumeration value="confirmed"/>
      <xs:enumeration value="shipped"/>
    </xs:restriction>
  </xs:simpleType>

  <xs:complexType name="Customer">
    <xs:sequence>
      <xs:element name="name" type="xs:string"/>
      <xs:element name="email" type="xs:string"/>
      <xs:element name="address">
        <xs:complexType>
          <xs:sequence>
            <xs:element name="street" type="xs:string"/>
            <xs:element name="city" type="xs:string"/>
            <xs:element name="country" type="xs:string"/>
          </xs:sequence>
          <xs:attribute name="type" type="xs:string"/>
        </xs:complexType>
      </xs:element>
    </xs:sequence>
    <xs:attribute name="id" type="xs:string" use="required"/>
  </xs:complexType>

  <xs:complexType name="Item">
    <xs:sequence>
      <xs:element name="title" type="xs:string"/>
      <xs:element name="price" type="xs:decimal"/>
    </xs:sequence>
    <xs:attribute name="id" type="xs:string"/>
    <xs:attribute name="sku" type="xs:string" use="required"/>
    <xs:attribute name="qty" type="xs:positiveInteger" use="required"/>
  </xs:complexType>
</xs:schema>`
