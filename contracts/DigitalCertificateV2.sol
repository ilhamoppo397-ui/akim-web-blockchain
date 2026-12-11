// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

contract DigitalCertificate {
    address public owner;

    struct Cert {
        string certificateId;
        string recipientName;
        string certificateType;
        string issuer;
        uint256 issuedAt;
        bytes32 certificateHash;
        bool revoked;
        bool exists;
    }

    mapping(string => Cert) private certificates;

    // Data satu sertifikat untuk penerbitan massal
    struct Input {
        string certificateId;
        string recipientName;
        string certificateType;
        string issuer;
        bytes32 certificateHash;
    }

    // Batas per transaksi supaya biaya gas tidak melebihi batas blok
    uint256 public constant BATCH_LIMIT = 50;

    event CertificateIssued(
        string indexed certificateId,
        string recipientName,
        string certificateType,
        uint256 issuedAt
    );

    event CertificateRevoked(
        string indexed certificateId,
        uint256 revokedAt
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner can call");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function getOwner() public view returns (address) {
        return owner;
    }

    function issueCertificate(
        string memory _certificateId,
        string memory _recipientName,
        string memory _certificateType,
        string memory _issuer,
        bytes32 _certificateHash
    ) public onlyOwner {
        _issue(_certificateId, _recipientName, _certificateType, _issuer, _certificateHash);
    }

    // Banyak sertifikat dalam satu transaksi. Kalau satu gagal, semuanya batal.
    function issueBatch(Input[] calldata _items) external onlyOwner {
        require(_items.length > 0 && _items.length <= BATCH_LIMIT, "Invalid batch size");
        for (uint256 i = 0; i < _items.length; i++) {
            Input calldata item = _items[i];
            _issue(item.certificateId, item.recipientName, item.certificateType, item.issuer, item.certificateHash);
        }
    }

    function _issue(
        string memory _certificateId,
        string memory _recipientName,
        string memory _certificateType,
        string memory _issuer,
        bytes32 _certificateHash
    ) private {
        require(!certificates[_certificateId].exists, "Certificate already exists");

        certificates[_certificateId] = Cert({
            certificateId: _certificateId,
            recipientName: _recipientName,
            certificateType: _certificateType,
            issuer: _issuer,
            issuedAt: block.timestamp,
            certificateHash: _certificateHash,
            revoked: false,
            exists: true
        });

        emit CertificateIssued(_certificateId, _recipientName, _certificateType, block.timestamp);
    }

    function revokeCertificate(string memory _certificateId) public onlyOwner {
        require(certificates[_certificateId].exists, "Certificate not found");
        require(!certificates[_certificateId].revoked, "Already revoked");

        certificates[_certificateId].revoked = true;

        emit CertificateRevoked(_certificateId, block.timestamp);
    }

    function verifyCertificate(string memory _certificateId) public view returns (Cert memory) {
        return certificates[_certificateId];
    }
}
